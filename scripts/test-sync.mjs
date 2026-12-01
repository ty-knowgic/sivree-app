// Google ドライブ同期（public/sync.js）を、偽の Drive と偽の Google ログインで確かめる。
// 実際の Google とは通信しない。端末は、別々の localStorage と別々の window で表す。
// 偽のログイン画面は iPhone の Safari と同じく、押した操作の中で（間に待ちを挟まずに）開いたときだけ開く。
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile(new URL('../public/sync.js', import.meta.url), 'utf8');
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
let failures = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` ${detail}`}`); if (!ok) failures++; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 共有のドライブ（appDataFolder）。ファイルは更新の順番（modifiedTime）を持つ
const drive = { files: [], calls: [], clock: 0, revoked: false, scope: SCOPE };
const newest = () => [...drive.files].sort((a, b) => b.modifiedTime - a.modifiedTime)[0];
const remote = () => newest()?.content;

function device({ storage = {}, profile = { regions: ['JP'], marker: 'initial' }, gis = true, url = 'https://example.test/' } = {}) {
  const dom = new JSDOM('<!doctype html><head></head><body></body>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  for (const [key, value] of Object.entries(storage)) w.localStorage.setItem(key, value);
  const popups = { opened: 0, blocked: 0 };
  let gesture = false;
  const installGis = () => {
    w.google = { accounts: { oauth2: {
      initTokenClient: (cfg) => ({
        requestAccessToken: () => {
          if (!gesture) { popups.blocked++; setTimeout(() => cfg.error_callback?.({ type: 'popup_failed_to_open' }), 0); return; }
          popups.opened++;
          setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600, scope: drive.scope }), 5);
        }
      }),
      hasGrantedAllScopes: (response, scope) => String(response.scope).split(' ').includes(scope),
      revoke: () => {}
    } } };
  };
  if (gis) installGis();
  else {
    // Google のスクリプトがまだない端末: <script> を追加すると、少し遅れて読み込まれる
    const append = w.document.head.appendChild.bind(w.document.head);
    w.document.head.appendChild = (node) => {
      if (!String(node.src).includes('accounts.google.com')) return append(node);
      setTimeout(() => { installGis(); node.onload?.(); }, 10);
      return node;
    };
  }
  const bump = (floor = 0) => w.localStorage.setItem('sivry.profile.updatedAt', String(Math.max(Date.now(), floor, Number(w.localStorage.getItem('sivry.profile.updatedAt')) + 1)));
  w.fetch = async (url, options = {}) => {
    if (drive.hook) await drive.hook(url, options, w);
    const json = (body, status = 200, headers = {}) => {
      const snapshot = JSON.stringify(body);
      return { ok: status < 400, status, headers: new Map(Object.entries(headers)), json: async () => JSON.parse(snapshot) };
    };
    if (url === '/api/profile') {
      if (options.method === 'PUT') {
        const expected = options.headers?.['X-Sivree-Profile-Version'];
        if (expected !== undefined && expected !== (w.localStorage.getItem('sivry.profile.updatedAt') ?? '0')) return json({}, 409);
        profile = JSON.parse(options.body);
        bump();
        w.dispatchEvent(new w.Event('sivree:profile-saved'));
      }
      return json(profile, 200, { 'X-Sivree-Profile-Version': w.localStorage.getItem('sivry.profile.updatedAt') ?? '0' });
    }
    const path = url.replace('https://www.googleapis.com', '');
    drive.calls.push(`${options.method || 'GET'} ${path.split('?')[0]}`);
    if (options.headers?.Authorization !== 'Bearer tok' || drive.revoked) return json({}, 401);
    if (path.startsWith('/drive/v3/files?')) {
      const files = path.includes('orderBy=modifiedTime%20desc') ? [...drive.files].sort((a, b) => b.modifiedTime - a.modifiedTime) : drive.files;
      return json({ files: files.map((file) => ({ id: file.id })) });
    }
    const id = path.match(/files\/([^?/]+)/)?.[1];
    const file = drive.files.find((f) => f.id === id);
    if (path.startsWith('/drive/v2/') && file) return json({ etag: `"${file.modifiedTime}"` });
    if (path.includes('alt=media')) return file ? json(file.content) : json({}, 404);
    if (options.method === 'DELETE') { drive.files = drive.files.filter((f) => f.id !== id); return json({}); }
    if (path.startsWith('/upload/')) {
      const raw = options.body;
      const content = JSON.parse(raw.includes('--sivree') ? raw.split('\r\n\r\n')[2].split('\r\n--')[0] : raw);
      if (file) {
        if (options.headers['If-Match'] !== `"${file.modifiedTime}"`) { drive.conflicts = (drive.conflicts || 0) + 1; return json({}, 412); }
        file.content = content; file.modifiedTime = ++drive.clock; return json({ id });
      }
      const created = { id: `f${drive.files.length + 1}-${drive.clock}`, modifiedTime: ++drive.clock, content };
      drive.files.push(created);
      return json({ id: created.id });
    }
    return json({}, 404);
  };
  w.eval(source);
  const events = [];
  w.SivreeSync.on((event) => events.push(event.type));
  return {
    sync: w.SivreeSync,
    window: w,
    popups,
    events,
    get profile() { return profile; },
    // 利用者の変更は、いまドライブにある設定より後に起きている。同じミリ秒に並ぶと、同期はドライブの側を新しいと見なすので
    // （sync.js の laterLocal は「より後」で比べる）、速い CI では時計次第で結果が変わっていた。1 ミリ秒後ろへずらして、実際の順番どおりにする
    edit(change) { profile = { ...profile, ...change }; bump((Date.parse(remote()?.savedAt) || 0) + 1); },
    /** 押した操作の中で呼ぶ（その間だけログイン画面を開ける） */
    tap(fn) { gesture = true; try { return fn(); } finally { gesture = false; } },
    /** 同じ端末でページを開き直す（localStorage と設定はそのまま） */
    reload(options = {}) {
      const copy = {};
      for (let i = 0; i < w.localStorage.length; i++) copy[w.localStorage.key(i)] = w.localStorage.getItem(w.localStorage.key(i));
      return device({ storage: copy, profile, ...options });
    },
    storage: (key) => JSON.parse(w.localStorage.getItem(key))
  };
}

const entry = (id, savedAt = '2026-10-02T00:00:00.000Z') => ({ id: id.repeat(16), title: id, sourceName: 's', sourceType: 'official', subgroup: '', url: `https://example.test/${id}`, publishedAt: '2026-10-01T00:00:00.000Z', savedAt, note: '' });
const ids = (profile) => (profile.savedItems ?? []).map((e) => e.id[0]).sort().join('');
const tapSync = (d) => d.tap(() => d.sync.syncNow());

let a = device();
check('クライアント ID があれば利用可能になる', a.sync.available === true);
check('同期していない端末は、開いても Google と通信しない', (await a.sync.auto()) === null && a.popups.opened + a.popups.blocked === 0 && drive.calls.length === 0);

// ---------- ログイン画面は押した操作の中でだけ開く（iPhone の条件） ----------
await a.sync.syncNow().then(() => check('押した操作の外では開けない', false), (error) => check('押した操作の外では開けない（ポップアップは止められる）', error.message === 'popup' && a.popups.blocked === 1));
a.edit({ marker: 'from-A' });
check('A: 押すとログイン画面が開き、初回はドライブが空なので送信する', (await tapSync(a)) === 'push' && a.popups.opened === 1 && remote()?.profile.marker === 'from-A' && remote().rev === 1);

// Google のスクリプトをまだ読み込んでいない端末で初めて押したとき: 読み込みを待つ間に操作の扱いが切れたら、もう一度押してもらう
let b = device({ gis: false, profile: { regions: ['CA'], marker: 'b-onboarding', onboarded: true, savedItems: [entry('x')] } });
b.edit({});
let firstTap = 'none';
await b.tap(() => b.sync.connect()).catch((error) => { firstTap = error.message; });
check('B: スクリプトの読み込みを待った後は開けず、もう一度押すよう知らせる', firstTap === 'popup' && b.popups.opened === 0, firstTap);

// ---------- 初めて同期する端末は、確認なしにドライブの設定を使い、保存した記事は両方を残す ----------
check('B: 2 回目に押すと開き、ドライブの設定（A の設定）を取り込む', (await b.tap(() => b.sync.connect())) === 'pull' && b.popups.opened === 1 && b.profile.marker === 'from-A' && b.profile.regions.join() === 'JP', JSON.stringify(b.profile));
check('B: この端末だけにあった保存した記事は残り、ドライブにも上がる', ids(b.profile) === 'x' && ids(remote().profile) === 'x' && remote().rev === 2);
check('B: 取り込みの後は「読み込んだ」と知らせる（画面を読み込み直す合図）', b.events.includes('pulled'));
check('A: 許可が残っていれば、押してもログイン画面を出さずに取り込む', (await tapSync(a)) === 'pull' && a.popups.opened === 1 && ids(a.profile) === 'x');
check('A: 取り込んだ直後は変更なし', (await tapSync(a)) === 'none');

// ---------- 開き直しても許可は残る（約 1 時間） ----------
a = a.reload();
check('A: 開き直すと、ログイン画面を出さずに自動で同期する', (await a.sync.auto()) === 'none' && a.popups.opened + a.popups.blocked === 0 && a.sync.needsAuth() === false);
a.edit({ marker: 'auto' });
a.window.dispatchEvent(new a.window.Event('sivree:profile-saved'));
await sleep(3300);
check('A: 開き直した後も、設定を保存すると数秒後に自動で送信する', remote().profile.marker === 'auto');

// ---------- 2 台の変更は確認なしに合わせる ----------
await tapSync(b);
await sleep(5);
a.edit({ excludedSources: ['aaaaaaaaaa'] });
b.edit({ savedItems: [entry('y', '2026-10-03T00:00:00.000Z'), ...b.profile.savedItems] });
check('B: 自分だけが変更したので送信する', (await tapSync(b)) === 'push' && ids(remote().profile) === 'xy');
check('A: 情報源の変更（A）と保存した記事（B）の両方が残る', (await tapSync(a)) === 'pull' && a.profile.excludedSources.join() === 'aaaaaaaaaa' && ids(a.profile) === 'xy' && remote().profile.excludedSources.join() === 'aaaaaaaaaa', JSON.stringify(a.profile));
check('B: 次の同期で A の情報源の変更を受け取る', (await tapSync(b)) === 'pull' && b.profile.excludedSources.join() === 'aaaaaaaaaa');
check('統合した記事は新しい順', a.profile.savedItems.map((e) => e.id[0]).join('') === 'yx');

// 削除も伝わる（両方の端末が変えていても、消した記事は戻らない）
a.edit({ savedItems: a.profile.savedItems.filter((e) => e.id[0] !== 'x') });
b.edit({ savedItems: [entry('z', '2026-10-04T00:00:00.000Z'), ...b.profile.savedItems] });
await tapSync(a);
check('B: A が消した記事は消え、B が加えた記事は残る', (await tapSync(b)) === 'pull' && ids(b.profile) === 'yz' && ids(remote().profile) === 'yz', ids(b.profile));
check('A: 同じ結果になる', (await tapSync(a)) === 'pull' && ids(a.profile) === 'yz');
b.edit({ excludedSources: [] });
await tapSync(b);
check('A: 情報源をオンに戻したことも伝わる', (await tapSync(a)) === 'pull' && a.profile.excludedSources.length === 0);

// 同じ設定を両方で変えたら、後から変えたほうを使う
a.edit({ marker: 'A-first' });
await sleep(5);
b.edit({ marker: 'B-later' });
await tapSync(b);
check('A: 相手のほうが後に変えた設定は、相手のものになる', (await tapSync(a)) === 'pull' && a.profile.marker === 'B-later');
b.edit({ marker: 'B-first' });
await tapSync(b);
await sleep(5);
a.edit({ marker: 'A-later' });
check('A: 自分のほうが後に変えた設定は、自分のものになる', (await tapSync(a)) === 'push' && a.profile.marker === 'A-later' && remote().profile.marker === 'A-later');
check('B: それを受け取る', (await tapSync(b)) === 'pull' && b.profile.marker === 'A-later');

// 候補（既定ではオフの情報源）: 両方でオンにした候補はどちらも残り、候補を最後に見た日は新しい方
a.edit({ extraSources: ['aaaaaaaaaa'], candidatesSeenAt: '2026-10-22' });
b.edit({ extraSources: ['bbbbbbbbbb'], candidatesSeenAt: '2026-10-25' });
await tapSync(b);
check('A: 候補のオンは両方が残り、見た日は新しい方', (await tapSync(a)) === 'pull' && [...a.profile.extraSources].sort().join() === 'aaaaaaaaaa,bbbbbbbbbb' && a.profile.candidatesSeenAt === '2026-10-25', JSON.stringify([a.profile.extraSources, a.profile.candidatesSeenAt]));
await tapSync(b);
b.edit({ extraSources: ['bbbbbbbbbb'] });
await tapSync(b);
check('A: 相手が候補をオフにしたら、こちらでもオフになる', (await tapSync(a)) === 'pull' && a.profile.extraSources.join() === 'bbbbbbbbbb');

// 記事の「関心がない…」: 除外キーワードと調整の記録は、端末ごとに足したものが両方残り、取り消しも伝わる
{
  const topic = (extra = {}) => ({ id: 'genai', label: '生成AI', enabled: true, weight: 1.6, keywords: ['LLM'], ...extra });
  const adjustment = (id, at, extra = {}) => ({ id, at, kind: 'exclude', topicId: 'genai', topicLabel: '生成AI', title: '', ...extra });
  const words = (profile) => [...(profile.topics.find((t) => t.id === 'genai').excludeKeywords ?? [])].sort().join();
  const recorded = (profile) => profile.adjustments.map((e) => e.id).join();
  await tapSync(b);
  a.edit({ topics: [topic()], adjustments: [] });
  await tapSync(a);
  await tapSync(b);
  check('「関心がない…」: 準備（両方に同じトピックがある）', b.profile.topics.length === 1 && b.profile.topics[0].weight === 1.6);

  a.edit({ topics: [topic({ excludeKeywords: ['家庭教師'] })], adjustments: [adjustment('a1xxxx', '2026-10-26T01:00:00.000Z', { keyword: '家庭教師' })] });
  b.edit({ topics: [topic({ excludeKeywords: ['tutor'] })], adjustments: [adjustment('b1xxxx', '2026-10-26T02:00:00.000Z', { keyword: 'tutor' })] });
  await tapSync(b);
  check('A: 端末ごとに足した除外キーワードは両方残り、記録は新しい順', (await tapSync(a)) === 'pull' && words(a.profile) === 'tutor,家庭教師' && recorded(a.profile) === 'b1xxxx,a1xxxx', JSON.stringify([a.profile.topics, a.profile.adjustments]));
  check('B: 同じ結果になる', (await tapSync(b)) === 'pull' && words(b.profile) === 'tutor,家庭教師' && recorded(b.profile) === 'b1xxxx,a1xxxx');

  // A が取り消し（キーワードと記録を外す）、B は別の語を足す: 取り消しは戻らず、足した語は残る
  a.edit({ topics: [topic({ excludeKeywords: ['tutor'] })], adjustments: a.profile.adjustments.filter((e) => e.id !== 'a1xxxx') });
  b.edit({ topics: [topic({ excludeKeywords: ['tutor', '家庭教師', 'quiz'] })], adjustments: [adjustment('b2xxxx', '2026-10-26T03:00:00.000Z', { keyword: 'quiz' }), ...b.profile.adjustments] });
  await tapSync(a);
  check('B: A が取り消した語は戻らず、B が足した語は残る', (await tapSync(b)) === 'pull' && words(b.profile) === 'quiz,tutor' && recorded(b.profile) === 'b2xxxx,b1xxxx', JSON.stringify([b.profile.topics, b.profile.adjustments]));
  check('A: 同じ結果になる', (await tapSync(a)) === 'pull' && words(a.profile) === 'quiz,tutor' && recorded(a.profile) === 'b2xxxx,b1xxxx');

  // 大文字小文字だけが違う語は1つにまとめる
  a.edit({ topics: [topic({ excludeKeywords: ['quiz', 'tutor', 'Robot'] })] });
  b.edit({ topics: [topic({ excludeKeywords: ['quiz', 'tutor', 'robot'] })] });
  await tapSync(b);
  await tapSync(a);
  check('大文字小文字だけが違う除外キーワードは重複させない', a.profile.topics[0].excludeKeywords.filter((w) => w.toLowerCase() === 'robot').length === 1, JSON.stringify(a.profile.topics[0].excludeKeywords));
  await tapSync(b);

  // 同じトピックの優先度を両方で下げたら、後から変えたほうを使う。記録は両方残る
  a.edit({ topics: [{ ...a.profile.topics[0], weight: 1 }], adjustments: [adjustment('a3xxxx', '2026-10-26T04:00:00.000Z', { kind: 'weight', from: 1.6, to: 1 }), ...a.profile.adjustments] });
  await sleep(5);
  b.edit({ topics: [{ ...b.profile.topics[0], weight: 0.6 }], adjustments: [adjustment('b3xxxx', '2026-10-26T05:00:00.000Z', { kind: 'weight', from: 1.6, to: 0.6 }), ...b.profile.adjustments] });
  await tapSync(b);
  check('A: 優先度は後に変えた側（B）の値、記録は両方残る', (await tapSync(a)) === 'pull' && a.profile.topics[0].weight === 0.6 && recorded(a.profile).split(',').includes('a3xxxx') && recorded(a.profile).split(',').includes('b3xxxx'), JSON.stringify([a.profile.topics[0].weight, recorded(a.profile)]));
  await tapSync(b);

  // 上限: 記録は新しい順に 60 件まで
  const many = Array.from({ length: 70 }, (_, i) => adjustment(`m${String(i).padStart(5, '0')}`, `2026-10-27T00:${String(i % 60).padStart(2, '0')}:00.000Z`, { keyword: `w${i}` }));
  a.edit({ adjustments: [...many, ...a.profile.adjustments].slice(0, 60) });
  b.edit({ adjustments: [...b.profile.adjustments] });
  await tapSync(a);
  check('B: 記録は 60 件までに収まる', (await tapSync(b)) === 'pull' && b.profile.adjustments.length <= 60, String(b.profile.adjustments.length));
  a.edit({ adjustments: [] });
  b.edit({ adjustments: [] });
  await tapSync(a);
  await tapSync(b);
}

// ---------- 許可の期限切れ・取り消し ----------
const expired = a.reload();
const token = expired.storage('sivree:sync-token');
expired.window.localStorage.setItem('sivree:sync-token', JSON.stringify({ ...token, expiresAt: Date.now() - 1 }));
check('期限が切れていたら、開いても Google の画面は出さず、同期ボタンを出す合図をする', (await expired.sync.auto()) === null && expired.popups.opened + expired.popups.blocked === 0 && expired.sync.needsAuth() && expired.events.includes('needs-auth'));
const callsBefore = drive.calls.length;
expired.edit({ marker: 'offline-edit' });
expired.window.dispatchEvent(new expired.window.Event('sivree:profile-saved'));
await sleep(50);
check('期限切れの間に保存しても送信はしない', drive.calls.length === callsBefore);
check('同期ボタンを押すと許可を取り直し、待っていた変更を送信する', (await tapSync(expired)) === 'push' && expired.popups.opened === 1 && remote().profile.marker === 'offline-edit' && !expired.sync.needsAuth());
a = expired;
drive.revoked = true;
check('別の端末で許可が取り消されたら、自動の同期は止まり、同期ボタンを出す', (await a.sync.auto()) === null && a.sync.needsAuth());
drive.revoked = false;
check('押すと許可を取り直して続ける', (await tapSync(a)) === 'none' && !a.sync.needsAuth());

// 設定の保存・貼り付けのタップ（prepare）: 許可が切れていれば、そのタップでログイン画面を開き、保存した変更を送る
const saver = a.reload();
saver.window.localStorage.setItem('sivree:sync-token', JSON.stringify({ ...saver.storage('sivree:sync-token'), expiresAt: Date.now() - 1 }));
saver.sync.prepare();
await sleep(20);
check('保存のタップの外で呼んでも、ログイン画面は開かず、同期ボタンを出す合図をする', saver.popups.opened === 0 && saver.events.includes('needs-auth') && saver.sync.needsAuth());
saver.tap(() => saver.sync.prepare());
await saver.window.fetch('/api/profile', { method: 'PUT', body: JSON.stringify({ ...saver.profile, marker: 'saved-with-tap' }) });
await sleep(100);
check('保存のタップでログイン画面を開き、許可が取れたら保存した変更を送る', saver.popups.opened === 1 && remote().profile.marker === 'saved-with-tap' && !saver.sync.needsAuth(), remote().profile.marker);
saver.tap(() => saver.sync.prepare());
check('許可が残っていれば、保存のタップでもログイン画面は開かない', saver.popups.opened === 1);
drive.scope = 'openid';
const noScope = a.reload();
noScope.window.localStorage.removeItem('sivree:sync-token');
await noScope.tap(() => noScope.sync.syncNow()).then(() => check('ドライブへのアクセスが許可されなかったら知らせる', false), (error) => check('ドライブへのアクセスが許可されなかったら知らせる', error.message === 'scope'));
drive.scope = SCOPE;

// ---------- アプリに戻ったときに、別の端末での変更を取り込む ----------
b.edit({ marker: 'while-away' });
await tapSync(b);
a.window.localStorage.setItem('sivry:sync', JSON.stringify({ ...a.storage('sivry:sync'), lastAt: Date.now() - 120000 }));
a.window.document.dispatchEvent(new a.window.Event('visibilitychange'));
await sleep(100);
check('戻ったときに自動で取り込む', a.profile.marker === 'while-away');

// ---------- 前の版で同期していた端末 ----------
const legacyRemote = remote();
const legacy = device({
  storage: {
    'sivry:sync': JSON.stringify({ enabled: true, baseRev: legacyRemote.rev, syncedAt: 1, lastAt: 1 }),
    'sivree:sync-token': JSON.stringify({ value: 'tok', expiresAt: Date.now() + 3600000 }),
    'sivry.profile.updatedAt': String(Date.now())
  },
  profile: { ...legacyRemote.profile, marker: 'legacy-unsent' }
});
check('前の版の端末: 送れていなかった変更は、ドライブが変わっていなければそのまま送る', (await legacy.sync.auto()) === 'push' && remote().profile.marker === 'legacy-unsent');
await tapSync(b);

// ---------- ドライブに設定ファイルが 2 つあるとき ----------
drive.files.unshift({ id: 'stale', modifiedTime: -1, content: { rev: 99, savedAt: '2026-01-01T00:00:00.000Z', profile: { marker: 'stale' } } });
const c = device({ profile: { marker: 'c' } });
check('ファイルが複数あれば、最後に更新されたものを使う（どの端末でも同じものを選ぶ）', (await tapSync(c)) === 'pull' && c.profile.marker === b.profile.marker, c.profile.marker);

// ---------- 削除・同期をやめる ----------
await c.sync.deleteRemote();
check('ドライブの保存データを削除できる（重複したファイルも含む）', drive.files.length === 0);
await c.sync.disconnect();
check('同期をやめると状態と許可を消す', c.window.localStorage.getItem('sivry:sync') === null && c.window.localStorage.getItem('sivree:sync-token') === null && c.window.localStorage.getItem('sivree:sync-base') === null);
check('同期をやめた端末は自動同期しない', (await c.sync.auto()) === null && !c.sync.needsAuth());

// ---------- Concurrent writes and edits during network requests ----------
async function pair() {
  drive.files = [];
  drive.hook = null;
  const profile = { regions: ['JP'], excludedSources: [], extraSources: [], hiddenItems: [], savedItems: [entry('a')], topics: [] };
  const left = device({ profile });
  left.edit({});
  await tapSync(left);
  const right = device({ profile });
  right.edit({});
  await tapSync(right);
  await tapSync(left);
  return [left, right];
}
function simultaneousUploads() {
  let arrived = 0;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  drive.hook = async (url, options) => {
    if (!url.includes('/upload/') || options.method !== 'PUT' || arrived >= 2) return;
    if (++arrived === 2) release();
    await barrier;
  };
}
{
  const [left, right] = await pair();
  left.edit({ excludedSources: ['aaaaaaaaaa'] });
  right.edit({ savedItems: [...right.profile.savedItems, entry('b')] });
  simultaneousUploads();
  await Promise.all([tapSync(left), tapSync(right)]);
  drive.hook = null;
  await tapSync(left); await tapSync(right);
  check('同時送信: 古い ETag の更新は拒否して再統合する', drive.conflicts > 0);
  check('同時送信: 両端末とドライブに、保存と除外の両方が残る', [left.profile, right.profile, remote().profile].every(p => ids(p) === 'ab' && p.excludedSources.join() === 'aaaaaaaaaa'));

  left.edit({ savedItems: left.profile.savedItems.filter(e => e.id[0] !== 'a') });
  right.edit({ savedItems: right.profile.savedItems.map(e => ({ ...e, note: e.id[0] === 'b' ? 'remote-note' : e.note })) });
  simultaneousUploads();
  await Promise.all([tapSync(left), tapSync(right)]);
  drive.hook = null;
  await tapSync(left); await tapSync(right);
  check('同時送信: 保存解除を戻さず、別の記事のメモも残す', [left.profile, right.profile, remote().profile].every(p => ids(p) === 'b' && p.savedItems[0].note === 'remote-note'));

  right.edit({ marker: 'remote-before-flight' }); await tapSync(right);
  left.edit({ excludedSources: ['aaaaaaaaaa', 'bbbbbbbbbb'] });
  let edited = false;
  drive.hook = async (url, options, w) => {
    if (w !== left.window || !url.includes('/upload/') || edited) return;
    edited = true;
    left.edit({ savedItems: [...left.profile.savedItems, entry('c')] });
  };
  await tapSync(left); drive.hook = null;
  check('通信中の編集: 取り込みで新しい保存を上書きせず、未同期のまま残す', ids(left.profile) === 'bc' && left.sync.needsSync());
  await tapSync(left); await tapSync(right);
  check('通信中の編集: 次の同期で保存・メモ・除外が収束する', [left.profile, right.profile, remote().profile].every(p => ids(p) === 'bc' && p.savedItems.find(e => e.id[0] === 'b').note === 'remote-note' && p.excludedSources.length === 2));

  right.edit({ marker: 'pull-with-local-race' }); await tapSync(right);
  let raced = false;
  drive.hook = async (url, options, w) => {
    if (w !== left.window || url !== '/api/profile' || options.method !== 'PUT' || raced) return;
    raced = true;
    left.edit({ hiddenItems: ['dddddddddddddddd'] });
  };
  await tapSync(left); drive.hook = null;
  await tapSync(left); await tapSync(right);
  check('取り込み直前の編集: 条件付きのローカル保存が競合を検知し、変更を残す', [left.profile, right.profile, remote().profile].every(p => p.hiddenItems.includes('dddddddddddddddd') && p.marker === 'pull-with-local-race'));

  left.edit({ marker: 'retry-after-failure' });
  const syncedAt = left.sync.state().syncedAt;
  const eventCount = left.events.length;
  drive.hook = async (url) => { if (url.includes('/upload/')) throw new Error('network'); };
  await tapSync(left).catch(() => {});
  check('送信失敗: 同期済み時刻を進めず、失敗と未同期を知らせる', left.sync.state().syncedAt === syncedAt && left.sync.state().error && left.sync.needsSync() && left.events.slice(eventCount).includes('error') && !left.events.slice(eventCount).includes('push'));
  drive.hook = null; await tapSync(left);
  check('送信失敗: 再試行に成功したときだけ失敗・未同期を解除する', !left.sync.state().error && !left.sync.needsSync() && remote().profile.marker === 'retry-after-failure');

  left.edit({ marker: 'conflict-retry-limit' });
  const beforeConflict = left.sync.state().syncedAt;
  let rejected = 0;
  drive.hook = async (url, options) => {
    if (url.includes('/upload/') && options.method === 'PUT') {
      const file = drive.files.find(f => url.includes(`/files/${f.id}?`));
      file.modifiedTime = ++drive.clock;
      rejected++;
    }
  };
  const conflict = await tapSync(left).catch(error => error.message);
  check('競合が続く場合: 上限で停止し、未同期の変更を保持する', conflict === 'conflict' && rejected === 5 && left.sync.needsSync() && left.sync.state().syncedAt === beforeConflict && left.profile.marker === 'conflict-retry-limit');
  drive.hook = null; await tapSync(left);

  left.edit({ marker: 'checkpoint-failure' });
  const storageProto = Object.getPrototypeOf(left.window.localStorage);
  const originalSet = storageProto.setItem;
  storageProto.setItem = function (key, value) {
    if (key === 'sivree:sync-base') throw new Error('quota');
    return originalSet.call(this, key, value);
  };
  const checkpoint = await tapSync(left).catch(error => error.message);
  storageProto.setItem = originalSet;
  check('同期状態の保存失敗: 成功とせず、未同期の変更を保持する', checkpoint === 'local-save' && left.sync.needsSync() && left.sync.state().error);
  await tapSync(left);
  check('同期状態の保存失敗: 復旧後の再試行で完了できる', !left.sync.needsSync() && remote().profile.marker === 'checkpoint-failure');
  left.window.close(); right.window.close();
}

// Two devices can create the first file simultaneously. Preserve both copies,
// merge them deterministically, and don't resurrect a later deletion.
{
  drive.files = [];
  const left = device({ profile: { savedItems: [entry('a')] } });
  const right = device({ profile: { savedItems: [entry('b')] } });
  left.edit({}); right.edit({});
  let arrived = 0; let release;
  const barrier = new Promise(resolve => { release = resolve; });
  drive.hook = async (url, options) => {
    if (!url.includes('/upload/') || options.method !== 'POST') return;
    if (++arrived === 2) release();
    await barrier;
  };
  await Promise.all([tapSync(left), tapSync(right)]);
  drive.hook = null;
  await tapSync(left); await tapSync(right);
  check('初回の同時作成: どちらの保存も両端末へ届く', ids(left.profile) === 'ab' && ids(right.profile) === 'ab');
  left.edit({ savedItems: left.profile.savedItems.filter(e => e.id[0] !== 'a') });
  await tapSync(left); await tapSync(right); await tapSync(left);
  check('初回の重複ファイル: 統合済みのコピーから削除記事が復活しない', ids(left.profile) === 'b' && ids(right.profile) === 'b');
  left.window.close(); right.window.close();
}
// ---------- 地域の並び順（regionOrder）は、要素ごとではなく、ひとまとまりの値として合わせる ----------
{
  const [left, right] = await pair();
  const orderOf = (d) => (d.profile.regionOrder ?? []).join();
  const allSame = (value) => [left.profile, right.profile, remote().profile].every((p) => (p.regionOrder ?? []).join() === value);
  left.edit({ regionOrder: ['米国', '日本', 'カナダ', '欧州', 'グローバル'] });
  await tapSync(left); await tapSync(right);
  check('並び順: 片方だけが並べ替えたら、もう片方もその順になる', allSame('米国,日本,カナダ,欧州,グローバル'), orderOf(right));
  // 両方が別々に並べ替える: 要素ごとに混ぜず、どちらか一方の順がそのまま残る（同じ要素が重なったり、欠けたりしない）
  left.edit({ regionOrder: ['欧州', '日本', '米国', 'カナダ', 'グローバル'] });
  right.edit({ regionOrder: ['カナダ', 'グローバル', '米国', '日本', '欧州'] });
  await tapSync(left); await tapSync(right); await tapSync(left); await tapSync(right);
  const settled = orderOf(left);
  check('並び順: 両方が別々に並べ替えても、どちらか一方の順に収束し、混ざらない',
    [settled === '欧州,日本,米国,カナダ,グローバル', settled === 'カナダ,グローバル,米国,日本,欧州'].some(Boolean) && allSame(settled), settled);
  // 「自動に戻す」（空）は、削除として伝わる。要素ごとの合わせ方だと、相手の順が残ってしまう
  left.edit({ regionOrder: [] });
  await tapSync(left); await tapSync(right);
  check('並び順: 自動に戻す（空）も、もう片方に伝わる', allSame(''), orderOf(right));
  // 並び順の変更は、ほかの項目（情報源のオン・オフ、保存した記事）の変更を妨げない
  left.edit({ regionOrder: ['日本', '米国'] });
  right.edit({ savedItems: [...right.profile.savedItems, entry('q')], excludedSources: ['bbbbbbbbbb'] });
  await tapSync(left); await tapSync(right); await tapSync(left);
  check('並び順: 同時に変えた保存記事・除外と、両方が残る', [left.profile, right.profile, remote().profile].every((p) => (p.regionOrder ?? []).join() === '日本,米国' && ids(p) === 'aq' && p.excludedSources.join() === 'bbbbbbbbbb'));
  // 古い版の画面（regionOrder を知らず、読み込みのときに落とす）と合わせても、並び順を削除とは見なさない
  left.edit({ marker: 'other-device-change' });
  await tapSync(left);
  right.edit({ marker: 'older-client' });
  delete right.profile.regionOrder;
  await tapSync(right); await tapSync(left);
  check('並び順: 項目を持たない古い画面と合わせても、ドライブの並び順を消さない', [left.profile, remote().profile].every((p) => (p.regionOrder ?? []).join() === '日本,米国') && remote().profile.marker === 'older-client', JSON.stringify(remote().profile.regionOrder));
  left.window.close(); right.window.close();
}
for (const url of ['http://192.168.1.12:4173/', 'http://100.64.0.1:4173/', 'https://192.168.1.12/', 'http://newtonian.tail78a3e5.ts.net:4173/']) {
  const d = device({ url, storage: { 'sivry:sync': JSON.stringify({ enabled: true }) } });
  const before = drive.calls.length;
  let error;
  try { await d.sync.connect(); } catch (e) { error = e.message; }
  await d.sync.auto();
  check(`非対応の生成元では認証もDrive通信もしない: ${url}`, d.sync.blockedOrigin && error === 'oauth-origin' && d.popups.opened === 0 && drive.calls.length === before && !d.sync.needsAuth());
  d.window.close();
}
for (const url of ['http://localhost:4173/', 'http://127.0.0.1:4173/', 'https://newtonian.tail78a3e5.ts.net:8443/', 'https://sivree.com/']) {
  const d = device({ url });
  check(`対応形式の生成元では認証を妨げない（Google側登録は別途必要）: ${url}`, !d.sync.blockedOrigin);
  d.window.close();
}
check('サーバー（Sivree）への通信はない: 通信先は /api/profile と Google のみ', drive.calls.every((call) => /\/(drive|upload)\//.test(call)));

console.log(failures ? `失敗: ${failures}` : 'すべて成功');
process.exit(failures ? 1 : 0);
