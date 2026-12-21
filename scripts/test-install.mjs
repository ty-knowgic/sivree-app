// 「ホーム画面に追加」: 端末ごとの案内の出し分け、設定の引き継ぎ（コピーと、ホーム画面版の「貼り付けて復元」）を確かめる。
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const src = (await Promise.all(['i18n.js', 'saved.js', 'app.js'].map(file => readFile(path.join(root, file), 'utf8')))).join('\n');
let failures = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` ${detail}`}`); if (!ok) failures++; };

const UA = {
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  line: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.0.0',
  webview: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  android: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36'
};
const base = { onboarded: true, regions: ['日本'], categories: ['経済'], topics: [], hiddenItems: [], excludedSources: [], savedItems: [] };

async function open({ ua = UA.iosSafari, phone = true, standalone = false, storage = {}, profile = base, touchPoints = 0, clipboard = '', clipboardDenied = false } = {}) {
  const dom = new JSDOM(html, { url: 'https://example.test/?q=1#/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const store = { profile: structuredClone(profile), puts: 0, written: null };
  const respond = body => ({ ok: true, status: 200, json: async () => structuredClone(body), headers: new Map() });
  w.fetch = async (url, init = {}) => {
    if (url === '/api/profile') {
      if (init.method === 'PUT') { store.puts++; store.profile = JSON.parse(init.body); }
      return respond(store.profile);
    }
    if (url === '/api/options') return respond({ regions: [{ value: '日本', sources: 1 }], categories: [{ value: '経済', articles: 1 }], topics: [] });
    if (url === '/api/filters') return respond({ categories: [], subgroups: {}, sourceTypes: [], regions: ['日本'], regionOrder: [] });
    if (url === '/api/config') return respond({ static: false });
    return respond({ items: [], total: 0 });
  };
  Object.defineProperty(w.navigator, 'userAgent', { value: ua, configurable: true });
  Object.defineProperty(w.navigator, 'maxTouchPoints', { value: touchPoints, configurable: true });
  Object.defineProperty(w.navigator, 'clipboard', { value: {
    writeText: async text => { store.written = text; },
    readText: async () => { if (clipboardDenied) throw new Error('denied'); return clipboard; }
  }, configurable: true });
  Object.defineProperty(w.screen, 'width', { value: phone ? 390 : 1440 });
  Object.defineProperty(w.screen, 'height', { value: phone ? 844 : 900 });
  w.matchMedia = query => ({ matches: (standalone && query.includes('standalone')) || (phone && query.includes('coarse')), addEventListener() {}, addListener() {} });
  w.IntersectionObserver = class { observe() {} disconnect() {} };
  w.Element.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.eval(`${src}\nwindow.__t = { state, installPlatform, showInstallCard, renderSettingsExtras, settingsDraft: p => { profileDraft = p; }, ready: () => i18nReady };`);
  await w.__t.ready();
  await new Promise(resolve => setTimeout(resolve, 60));
  return { w, store, $: selector => w.document.querySelector(selector) };
}
const until = async (cond, ms = 2000) => { const t0 = Date.now(); while (!cond() && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 10)); return cond(); };
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
// 2回目以降の訪問（前回は1日前）
const returning = () => ({ 'sivry:visit': JSON.stringify({ prev: 0, current: Date.now() - 86400000 }) });

// 端末の区別
for (const [name, options, expected] of [
  ['iPhone の Safari', { ua: UA.iosSafari }, 'ios-safari'],
  ['iPhone の Chrome', { ua: UA.iosChrome }, 'ios-other'],
  ['iPad（Mac を名乗る）', { ua: UA.ipad, touchPoints: 5 }, 'ios-safari'],
  ['LINE の中のブラウザ', { ua: UA.line }, 'in-app'],
  ['アプリ内の WebView', { ua: UA.webview }, 'in-app'],
  ['Android', { ua: UA.android }, 'android'],
  ['パソコン', { ua: UA.desktop, phone: false }, 'other']
]) {
  const { w } = await open(options);
  check(`端末の区別: ${name}`, w.__t.installPlatform() === expected, w.__t.installPlatform());
}

// カードを出す条件
let app = await open();
check('初めての訪問ではカードを出さない', !app.$('#installCard'));
app = await open({ storage: returning() });
check('スマートフォンの2回目の訪問でカードを出す', Boolean(app.$('#listView > #installCard:first-child')));
app = await open({ storage: returning(), standalone: true });
check('ホーム画面から開いたときは出さない', !app.$('#installCard'));
app = await open({ storage: returning(), phone: false, ua: UA.desktop });
check('パソコンでは出さない', !app.$('#installCard'));
app = await open({ storage: { ...returning(), 'sivree:installHint': '2026-11-05T00:00:00Z' } });
check('以前の一度きりの通知を見た人にも出す', Boolean(app.$('#installCard')));
click(app.w, app.$('#installCard [data-install="dismiss"]'));
check('閉じると消え、閉じたことを覚える', !app.$('#installCard') && Boolean(app.w.localStorage.getItem('sivree:installDismissed')));
app.w.__t.showInstallCard();
check('閉じた後は出さない', !app.$('#installCard'));

// iPhone の手順と設定のコピー
app = await open({ storage: returning() });
click(app.w, app.$('#installCard [data-install="open"]'));
check('iPhone では手順を3つ示す', app.w.document.querySelectorAll('#installSheet .install-steps li').length === 3);
check('設定を読み終えるとコピーできる', await until(() => app.$('[data-install-action="copy-settings"]')?.disabled === false));
click(app.w, app.$('[data-install-action="copy-settings"]'));
check('コピーされるのは今の設定', await until(() => app.store.written !== null) && JSON.parse(app.store.written).regions[0] === '日本');
check('手順の画面はコピー後も開いたまま', Boolean(app.$('#installSheet')));
app.w.document.dispatchEvent(new app.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
check('Esc で閉じ、カードは残る', !app.$('#installSheet') && Boolean(app.$('#installCard')));

// アプリ内ブラウザ
app = await open({ storage: returning(), ua: UA.line });
click(app.w, app.$('#installCard [data-install="open"]'));
click(app.w, app.$('[data-install-action="copy-url"]'));
check('アプリ内ブラウザではアドレス（検索条件なし）をコピーする', await until(() => app.store.written !== null) && app.store.written === 'https://example.test/', app.store.written);

// 確認画面を出せるブラウザ
app = await open({ storage: returning(), ua: UA.android });
let prompted = 0;
const promptEvent = outcome => {
  const event = new app.w.Event('beforeinstallprompt', { cancelable: true });
  event.prompt = () => { prompted++; };
  event.userChoice = Promise.resolve({ outcome });
  return event;
};
const dismissedPrompt = promptEvent('dismissed');
app.w.dispatchEvent(dismissedPrompt);
check('ブラウザ自身の案内は止める', dismissedPrompt.defaultPrevented);
click(app.w, app.$('#installCard [data-install="open"]'));
check('ボタンのタップの中で確認画面を出し、手順は出さない', prompted === 1 && !app.$('#installSheet'));
await new Promise(resolve => setTimeout(resolve, 20));
check('確認画面で断ったらカードは残る', Boolean(app.$('#installCard')));
click(app.w, app.$('#installCard [data-install="open"]'));
check('合図を使い切った後は手順を出す', Boolean(app.$('#installSheet .install-steps')) && !app.$('[data-install-action="copy-settings"]'));
click(app.w, app.$('[data-install-action="close"]'));
app.w.dispatchEvent(promptEvent('accepted'));
click(app.w, app.$('#installCard [data-install="open"]'));
check('追加したらカードを消す', await until(() => !app.$('#installCard')));

// 設定画面の入口
const hasEntry = a => { a.w.__t.settingsDraft(structuredClone(base)); const box = a.w.document.createElement('div'); box.innerHTML = a.w.__t.renderSettingsExtras(); return box.querySelector('.install-section'); };
check('設定画面に入口がある（スマートフォン）', hasEntry(await open())?.hidden === false);
check('ホーム画面版の設定画面には出さない', hasEntry(await open({ standalone: true })) === null);
check('追加の手段がないパソコンでは隠す', hasEntry(await open({ phone: false, ua: UA.desktop }))?.hidden === true);

// ホーム画面版の「貼り付けて復元」
const fresh = { ...base, onboarded: false, regions: [], categories: [] };
const copied = JSON.stringify({ ...base, regions: ['米国'], savedItems: [] });
app = await open({ profile: fresh });
check('ブラウザの初回画面には復元の欄を出さない', !app.$('[data-action="paste-profile"]'));
app = await open({ profile: fresh, standalone: true, clipboard: copied });
check('ホーム画面版の初回画面に「貼り付けて復元」がある', await until(() => app.$('[data-action="paste-profile"]')));
click(app.w, app.$('[data-action="paste-profile"]'));
check('1タップで復元して一覧に移る', await until(() => app.store.profile.regions[0] === '米国' && app.$('#onboardingView').hidden) && app.w.__t.state.needsOnboarding === false);

for (const [name, options] of [['読み取りを許可されないとき', { clipboardDenied: true }], ['設定ではない内容のとき', { clipboard: 'https://example.test/' }], ['中身の無いオブジェクトのとき', { clipboard: '{}' }]]) {
  app = await open({ profile: fresh, standalone: true, ...options });
  await until(() => app.$('[data-action="paste-profile"]'));
  click(app.w, app.$('[data-action="paste-profile"]'));
  check(`${name}は何も変えず、手で貼る欄を出す`, await until(() => app.$('#onboardingView textarea')) && app.store.puts === 0);
}
app.$('#onboardingView textarea').value = copied;
click(app.w, app.$('[data-action="import-profile"]'));
check('手で貼っても復元できる', await until(() => app.store.profile.regions[0] === '米国' && app.$('#onboardingView').hidden));

process.exit(failures ? 1 : 0);
