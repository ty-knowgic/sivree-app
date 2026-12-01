performance.mark?.('sivree:start');
const tabsEl = document.getElementById('tabs');
const subgroupFilter = document.getElementById('subgroupFilter');
const sourceTypeFilter = document.getElementById('sourceTypeFilter');
const keywordInput = document.getElementById('keywordInput');
const searchToggle = document.getElementById('searchToggle');
const searchBar = document.getElementById('searchBar');
const listView = document.getElementById('listView');
const newsList = document.getElementById('newsList');
const listEnd = document.getElementById('listEnd');
const moreButton = document.getElementById('moreButton');
const endNote = document.getElementById('endNote');
const status = document.getElementById('status');
const detailView = document.getElementById('detailView');
const backButton = document.getElementById('backButton');
const shareButton = document.getElementById('shareButton');
const saveButton = document.getElementById('saveButton');
const todayEl = document.getElementById('today');
const settingsView = document.getElementById('settingsView');
const settingsButton = document.getElementById('settingsButton');
const onboardingView = document.getElementById('onboardingView');
const savedView = document.getElementById('savedView');
const savedButton = document.getElementById('savedButton');
const savedCount = document.getElementById('savedCount');
const syncButton = document.getElementById('syncButton');

const ALL_TAB = '';
// 関心プロフィールに一致する記事を関連度順に並べるタブ
const FOR_YOU_TAB = '__for_you';
const SOURCE_TYPE_LABELS = { official: '政府・自治体', corporate: '企業', research: '研究機関', npo: '団体・NPO' };
const SOURCE_BADGES = { corporate: '企業', research: '研究', npo: '団体' };
// 初回の質問と設定で使う、地域・分野の説明
const REGION_INFO = {
  カナダ: '連邦政府・カナダ銀行・統計局・研究機関',
  日本: '官邸・各省庁・日本銀行・企業の発表',
  米国: '連邦政府・規制当局・企業',
  欧州: 'EU・英国',
  グローバル: '国際機関・多国籍企業'
};

// ---------- 地域の並び順 ----------
// 初回の質問・地域の絞り込み・設定の情報源と候補の一覧の並びは、すべて regionOrder で決める（ほかで順を持たない）。
// 利用者が設定で並べ替えたとき（profile.regionOrder）はその順。空のときは自動で、
// 端末の言語・地域に当たる地域を先頭に、残りは既定の情報源が多い順、グローバルは最後。特定の国を固定した順は持たない
const REGION_GLOBAL = 'グローバル';
const REGION_VALUES = ['日本', 'カナダ', '米国', '欧州', REGION_GLOBAL];
// 欧州は EU・英国と、欧州経済領域・スイス（国の指定がある言語タグ用）
const EUROPE_COUNTRIES = new Set(['AT', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK']);
// 国の指定がない言語タグで、地域を決められる言語（英語・スペイン語・フランス語・ポルトガル語などは複数の地域にまたがるため決めない）
const EUROPE_LANGUAGES = new Set(['bg', 'cs', 'cy', 'da', 'de', 'el', 'et', 'fi', 'ga', 'hr', 'hu', 'is', 'it', 'lt', 'lv', 'mt', 'nb', 'nl', 'nn', 'no', 'pl', 'ro', 'sk', 'sl', 'sv']);

/** 端末の言語設定（順に）と表示言語から、いちばん近い地域。決められなければ空 */
function homeRegion() {
  const tags = [...(navigator.languages?.length ? navigator.languages : [navigator.language]), getLang()].filter(Boolean);
  for (const tag of tags) {
    let country = '';
    let language = String(tag).split('-')[0].toLowerCase();
    try {
      const parsed = new Intl.Locale(tag);
      country = parsed.region ?? '';
      language = parsed.language;
    } catch {
      // 解釈できない言語タグは、先頭の言語名だけで見る
    }
    if (country) {
      if (country === 'JP') return '日本';
      if (country === 'CA') return 'カナダ';
      if (country === 'US') return '米国';
      if (EUROPE_COUNTRIES.has(country)) return '欧州';
    } else if (language === 'ja') {
      return '日本';
    } else if (EUROPE_LANGUAGES.has(language)) {
      return '欧州';
    }
  }
  return '';
}

/** 地域ごとの既定の情報源の数（初回の質問の選択肢から。まだ読み込めていなければ空） */
function regionSourceCounts() {
  return new Map((choiceOptions?.regions ?? []).map(option => [option.value, option.sources]));
}

/** いま使う並べ替えの指定。設定を開いている間は、保存前の下書き */
function regionPreference() {
  const draft = !settingsView.hidden && profileDraft ? profileDraft.regionOrder : null;
  return draft ?? state.regionOrderPref;
}

/** 地域を並べた配列（values を省くと、すべての地域）。指定した順にない地域は、自動の順で後ろに続ける */
function regionOrder(values = [...new Set([...(choiceOptions?.regions ?? []).map(option => option.value), ...REGION_VALUES])]) {
  const home = homeRegion();
  const counts = regionSourceCounts();
  const automatic = [...values].sort((a, b) =>
    Number(b === home) - Number(a === home)
    || Number(a === REGION_GLOBAL) - Number(b === REGION_GLOBAL)
    || (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
    || a.localeCompare(b, locale()));
  const chosen = (regionPreference() ?? []).filter(region => values.includes(region));
  return [...new Set([...chosen, ...automatic])];
}

/** 地域の順位（小さいほど先）。一覧を並べるときに1回だけ作って使う */
function regionRanker() {
  const order = regionOrder();
  return region => (order.includes(region) ? order.indexOf(region) : order.length);
}
const CATEGORY_INFO = {
  政治: '政府の方針・法案・選挙',
  経済: '金融政策・統計・企業の決算や M&A',
  投資: '政府の投資策・スタートアップの資金調達',
  安全保障: '防衛・サイバーセキュリティ',
  国際: '外交・国際機関',
  社会: '保健・福祉・教育・地域の暮らし',
  テクノロジー: 'ロボット・半導体・デジタル政策',
  生成AI: 'LLM・AI エージェント・AI 企業の発表',
  サイエンス: '数学・科学・工学（STEM）の研究成果',
  '文化・芸術': '芸術・文化財・文化政策',
  イベント: '催し・展示会・カンファレンス'
};
// 発信元の種別の表示名（現在の言語）
const typeLabel = type => t(SOURCE_TYPE_LABELS[type] ?? type);
const typeBadge = type => (SOURCE_BADGES[type] ? t(SOURCE_BADGES[type]) : '');
const listJoin = items => formatList(items);
const PAGE_SIZE = 30;
const STORAGE_KEY = 'personal-news:list-state';
// ご意見・情報源のリクエストの送り先。別のフォームを使う場合はここを置き換える
const FEEDBACK_URL = 'https://github.com/ty-knowgic/sivree-app/issues/new';
const HIDDEN_LIMIT = 300;
const IMAGES_KEY = 'sivry:images';
const VISIT_KEY = 'sivry:visit';
const VISIT_GAP = 30 * 60 * 1000;
const CITE_FORMAT_KEY = 'sivree:citeFormat';
const READ_KEY = 'sivree:read';
const READ_LIMIT = 300;
const INSTALL_DISMISSED_KEY = 'sivree:installDismissed';
// 記事の画面で選べる引用の書式（資料用と CSV は、保存した記事の一覧からの書き出しだけ）
const CITE_FORMATS = ['plain', 'apa', 'markdown', 'bibtex', 'ris'];
const SAVED_FORMATS = ['plain', 'brief', 'ai', 'apa', 'markdown', 'bibtex', 'ris', 'csv'];

// 記事の画像は発信元のサーバーから直接読み込まれ、閲覧していることが発信元に伝わる（IP アドレスなど）。そのため、初期状態では表示しない
function imagesOn() {
  try { return localStorage.getItem(IMAGES_KEY) === '1'; } catch { return false; }
}
function setImagesOn(on) {
  try { localStorage.setItem(IMAGES_KEY, on ? '1' : '0'); } catch { /* 保存できなければ今回だけ切り替わる */ }
}
const articleImage = item => (imagesOn() ? safeUrl(item.imageUrl) : '');

// 画像を読み込めなかったとき。インラインの onerror は使わない（Content-Security-Policy で禁止しているため）
document.addEventListener('error', (event) => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) return;
  const kind = img.dataset.fallback;
  if (kind === 'hero') {
    img.closest('.hero')?.classList.add('no-image');
    img.remove();
  } else if (kind === 'thumb') {
    const placeholder = document.createElement('div');
    placeholder.className = 'thumb-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.textContent = img.dataset.initials ?? '';
    img.replaceWith(placeholder);
  } else if (kind === 'figure') {
    img.parentElement?.remove();
  }
}, true);

const state = {
  tab: FOR_YOU_TAB,
  // 利用者が並べ替えた地域の順（空なら自動）と、地域の絞り込みに出す地域
  regionOrderPref: [],
  filterRegions: [],
  // タブごとに地域の選択を覚えておく
  subgroupByTab: {},
  // 発信元の種別（企業 / 公的機関）もタブごとに覚えておく
  sourceTypeByTab: {},
  keyword: '',
  // 検索中だけ: いまのタブの外にある一致（「すべて」の件数と、オフの情報源）
  elsewhere: null,
  items: [],
  total: 0,
  loadingMore: false,
  summaryEnabled: false
};

// 一覧で取得済みの記事。詳細画面を開いたときに即座に表示するために使う
const itemsById = new Map();
let requestSeq = 0;
let listScrollY = 0;
let openedFromList = false;
let currentDetail = null;

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const ICONS = {
  sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  quote: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h4v4H8a1 1 0 0 0-1 1v4"/><path d="M15 7h4v4h-3a1 1 0 0 0-1 1v4"/></svg>',
  stack: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>',
  external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>'
};

// ---------- 共通 ----------

// フィード由来の文字列は信頼できないため、HTML に埋め込む前に必ずエスケープする
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale(), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

// 「30日で0件」の情報源に添える、フィードの最新の発表日。静かな情報源と、取得できていない情報源を見分けるため
function formatLatestAnnouncement(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  return t('最新の発表は{date}', { date: date.toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' }) });
}

function formatRelative(value) {
  const date = new Date(value);
  const diff = Date.now() - date.getTime();
  if (Number.isNaN(diff)) return '';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t('たった今');
  if (minutes < 60) return formatAgo('minute', minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatAgo('hour', hours);
  return date.toLocaleString(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function dayKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function dayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const md = date.toLocaleDateString(locale(), { month: 'long', day: 'numeric', weekday: 'short' });
  if (dayKey(date) === dayKey(today)) return { main: t('今日'), sub: md };
  if (dayKey(date) === dayKey(yesterday)) return { main: t('昨日'), sub: md };
  return { main: md, sub: '' };
}

// 発信元名から、サムネイル代わりのタイルに表示する頭文字を作る
function sourceInitials(name) {
  const text = String(name ?? '').trim();
  if (/^[\x00-\x7F]+$/.test(text)) {
    const words = text.split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words.slice(0, 2).map(w => w[0]).join('') : text.slice(0, 2)).toUpperCase();
  }
  return text.slice(0, 1);
}

function displayTitle(item) {
  return item.ai?.headlineJa || item.title;
}

function primaryCategory(item) {
  return state.tab && item.categories?.includes(state.tab) ? state.tab : item.category;
}

function isForYou() {
  return state.tab === FOR_YOU_TAB;
}

function showToast(message, action) {
  document.querySelectorAll('.toast').forEach(old => old.remove());
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.append(message);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-action';
    button.textContent = action.label;
    button.addEventListener('click', () => { toast.remove(); action.run(); });
    toast.append(button);
  }
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), action ? 6000 : 4500);
}

/** 保存済みのプロフィールを読み、変更して保存する。保存した結果を返す */
let profileWrites = Promise.resolve();
function updateProfile(change) {
  // 「読む → 変更 → 書く」を1件ずつ順に行う。重なると、後の書き込みが先の変更を上書きしてしまう
  const run = profileWrites.then(async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const snapshot = await fetch('/api/profile');
      if (!snapshot.ok) throw new Error('profile-read');
      const profile = await snapshot.json();
      const version = snapshot.headers?.get('X-Sivree-Profile-Version');
      const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(version !== null && version !== undefined ? { 'X-Sivree-Profile-Version': version } : {}) },
        body: JSON.stringify(change(profile))
      });
      if (response.status === 409) continue;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }
    throw new Error('profile-conflict');
  });
  profileWrites = run.catch(() => {});
  return run;
}

/** コピーした設定を読み込む。貼り付けた設定に保存した記事がなくても（古い設定のコピーなど）、この端末の保存した記事は消さない */
function importProfile(parsed) {
  return updateProfile(current => ({ ...parsed, savedItems: SivreeSaved.mergeSavedItems(parsed.savedItems, current.savedItems) }));
}

// ---------- 保存した記事と引用 ----------

let savedItems = [];
let savedIds = new Set();

function setSaved(list) {
  savedItems = Array.isArray(list) ? list : [];
  savedIds = new Set(savedItems.map(entry => entry.id));
  savedCount.textContent = savedItems.length > 99 ? '99+' : String(savedItems.length);
  savedCount.hidden = !savedItems.length;
}

const isSaved = id => savedIds.has(id);
const bookmarkIcon = filled => (filled ? ICONS.bookmark.replace('<svg', '<svg class="is-filled"') : ICONS.bookmark);
const formatLabel = format => ({ plain: t('出典表記'), brief: t('資料用'), ai: t('AI用'), apa: 'APA', markdown: 'Markdown', bibtex: 'BibTeX', ris: 'RIS', csv: 'CSV' })[format];

function citeFormat(allowListOnly) {
  try {
    const saved = localStorage.getItem(CITE_FORMAT_KEY);
    if (saved && SivreeSaved.FORMATS[saved] && (allowListOnly || !SivreeSaved.LIST_ONLY_FORMATS.includes(saved))) return saved;
  } catch {
    // 保存した選択が読めなければ既定の書式
  }
  return 'plain';
}

function setCiteFormat(format) {
  try { localStorage.setItem(CITE_FORMAT_KEY, format); } catch { /* 保存できなければ今回だけ */ }
}

/** 引用の書式に渡す、現在の言語での発信元名と出典表記の文 */
function citeContext() {
  return {
    locale: locale(),
    accessed: new Date(),
    sourceName: entry => t(entry.sourceName),
    plain: fields => t('{source}「{title}」（{date}発表）{url}（{accessed}閲覧）', fields),
    briefItem: fields => t('{source}「{title}」', fields),
    briefNote: fields => t('メモ: {note}', fields),
    undated: t('発表日不明'),
    aiIntro: fields => t('以下は、一次情報源（政府・企業・研究機関など）の発表のうち、私が記録しておきたい{n}件の見出しと URL です。本文は含まれていません。この話題の記録として覚えておいてください。内容が必要なときは URL から原文を読み、読めない場合は推測せず、そう伝えてください。', fields)
  };
}

async function copyText(text, message) {
  try {
    // CSV の先頭の BOM（Excel 用）は、貼り付けるときには不要
    await navigator.clipboard.writeText(text.replace(/^\uFEFF/, ''));
    showToast(message);
  } catch {
    showToast(t('コピーできませんでした'));
  }
}

function downloadText(filename, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 記事を保存する／保存を解除する。保存した記事はプロフィールに入り、設定と同じ方法で端末間に移せる */
async function toggleSave(item) {
  // 画面内のボタンから押した場合、描き直しで外れたフォーカスを戻す（アプリバーのボタンは描き直さないので、そのまま）
  const fromPage = detailView.contains(document.activeElement);
  const record = SivreeSaved.toSavedItem(item);
  if (!record) {
    showToast(t('保存できませんでした'));
    return;
  }
  let outcome = 'saved';
  let removed = null;
  try {
    const profile = await updateProfile((current) => {
      const list = current.savedItems ?? [];
      const existing = list.find(entry => entry.id === item.id);
      if (existing) {
        outcome = 'removed';
        removed = existing;
        return { ...current, savedItems: list.filter(entry => entry.id !== item.id) };
      }
      if (list.length >= SivreeSaved.LIMIT) throw new Error('full');
      outcome = 'saved';
      return { ...current, savedItems: [record, ...list] };
    });
    setSaved(profile.savedItems);
  } catch (error) {
    showToast(error.message === 'full' ? t('保存できる上限（{n}件）に達しました。不要な記事の保存を解除してください。', { n: SivreeSaved.LIMIT }) : t('保存できませんでした'));
    return;
  }
  if (currentDetail?.id === item.id) {
    renderDetail();
    if (fromPage) detailView.querySelector('[data-action="toggle-save"]')?.focus();
  }
  if (outcome === 'saved') {
    showToast(t('記事を保存しました'), { label: t('保存した記事'), run: () => { location.hash = '#/saved'; } });
  } else {
    showToast(t('保存を解除しました'), {
      label: t('元に戻す'),
      run: () => restoreSaved(removed).then(() => { if (currentDetail?.id === item.id) renderDetail(); }).catch(() => showToast(t('保存できませんでした')))
    });
  }
}

/** 解除した記事を元に戻す（記録は保存した日時のまま、元の位置に入る） */
async function restoreSaved(record) {
  const profile = await updateProfile(current => ({ ...current, savedItems: SivreeSaved.mergeSavedItems([record], current.savedItems ?? []) }));
  setSaved(profile.savedItems);
}

function renderCitePanel(record) {
  const format = citeFormat(false);
  const text = SivreeSaved.formatCitations([record], format, citeContext());
  return `
    <section class="cite-panel" aria-label="${escapeHtml(t('引用'))}">
      <div class="cite-formats" role="group" aria-label="${escapeHtml(t('引用の書式'))}">
        ${CITE_FORMATS.map(name => `<button class="cite-format" type="button" data-cite-format="${name}" aria-pressed="${name === format}">${escapeHtml(formatLabel(name))}</button>`).join('')}
      </div>
      <pre class="cite-text" dir="auto" tabindex="0">${escapeHtml(text)}</pre>
      <div class="cite-foot">
        <button class="secondary-button" type="button" data-action="copy-cite">${escapeHtml(t('引用をコピー'))}</button>
        <p class="settings-note">${escapeHtml(t('見出しは発信元の原題、発表日は発信元の地域の日付です。引用する前に元記事でご確認ください。'))}</p>
      </div>
    </section>
  `;
}

/** アプリバーの保存ボタン（詳細画面だけ）。URL などが足りず保存できない記事・サンプルには出さない */
function updateSaveButton(item) {
  const savable = Boolean(item) && !item.isSample && Boolean(SivreeSaved.toSavedItem(item));
  saveButton.hidden = !savable;
  if (!savable) return;
  const saved = isSaved(item.id);
  saveButton.classList.toggle('is-on', saved);
  saveButton.setAttribute('aria-pressed', String(saved));
}

/** 詳細画面の「保存」「引用」。URL などが足りず保存できない記事には出さない */
function renderDetailTools(item) {
  const record = SivreeSaved.toSavedItem(item);
  if (!record) return '';
  const saved = isSaved(item.id);
  const open = Boolean(currentDetail?.citeOpen);
  return `
    <div class="detail-tools">
      <button class="tool-button${saved ? ' is-on' : ''}" type="button" data-action="toggle-save" aria-pressed="${saved}">${bookmarkIcon(saved)}${escapeHtml(saved ? t('保存済み') : t('保存'))}</button>
      <button class="tool-button${open ? ' is-on' : ''}" type="button" data-action="toggle-cite" aria-expanded="${open}">${ICONS.quote}${escapeHtml(t('引用'))}</button>
      <button class="tool-button" type="button" data-action="share-ai">${ICONS.share}${escapeHtml(t('AIに共有'))}</button>
    </div>
    ${open ? renderCitePanel(savedItems.find(entry => entry.id === item.id) ?? record) : ''}
  `;
}

/**
 * ハッシュタグは発信元・分野・地域の名前（日本語）から作られているため、表示は現在の言語にする。
 * 検索には元のタグ（記事のデータと同じ日本語）を使うので、押したときの検索結果は変わらない
 */
function sep() {
  return getLang() === 'ja' ? '・' : ' · ';
}

function hashtagLabel(tag, item) {
  const name = tag.replace(/^#/, '');
  const squeeze = text => text.replace(/\s+/g, '');
  const source = squeeze(item.sourceName) === name ? squeeze(t(item.sourceName)) : null;
  return `#${source ?? squeeze(t(name))}`;
}

function saveListState() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ tab: state.tab, subgroupByTab: state.subgroupByTab, sourceTypeByTab: state.sourceTypeByTab }));
  } catch {
    // プライベートブラウズなどで保存できなくても動作は続ける
  }
}

function restoreListState() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved) {
      state.tab = saved.tab ?? FOR_YOU_TAB;
      state.subgroupByTab = saved.subgroupByTab ?? {};
      state.sourceTypeByTab = saved.sourceTypeByTab ?? {};
    }
  } catch {
    // 保存データが読めない場合は初期状態で始める
  }
}

// ---------- タブ ----------

function renderTabs(categories) {
  const tabs = [
    { value: FOR_YOU_TAB, label: t('マイニュース'), cat: 'foryou' },
    { value: ALL_TAB, label: t('すべて'), cat: 'all' },
    ...categories.map(c => ({ value: c, label: t(c), cat: c }))
  ];
  if (!tabs.some(tab => tab.value === state.tab)) state.tab = FOR_YOU_TAB;

  tabsEl.innerHTML = tabs.map(tab => `
    <button class="tab" type="button" role="tab" data-tab="${escapeHtml(tab.value)}" data-cat="${escapeHtml(tab.cat)}"
      aria-selected="${tab.value === state.tab}">${escapeHtml(tab.label)}</button>
  `).join('');

  tabsEl.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

function selectTab(value) {
  if (value === state.tab) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  state.tab = value;
  tabsEl.querySelectorAll('.tab').forEach(tab => {
    const selected = tab.dataset.tab === value;
    tab.setAttribute('aria-selected', String(selected));
    if (selected) tab.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  });
  syncFilterControls();
  saveListState();
  window.scrollTo(0, 0);
  refreshNews();
}

/** 地域の絞り込み。並びは regionOrder が決める（情報源の数が分かったあとに、並べ直すためにも呼ぶ） */
function renderRegionOptions() {
  const current = subgroupFilter.value;
  subgroupFilter.innerHTML = [`<option value="">${escapeHtml(t('すべての地域'))}</option>`,
    ...regionOrder(state.filterRegions).map(region => `<option value="${escapeHtml(region)}">${escapeHtml(t(region))}</option>`)].join('');
  subgroupFilter.value = current;
}

function renderFilterOptions(filters) {
  if (Array.isArray(filters.regionOrder)) state.regionOrderPref = filters.regionOrder;
  state.filterRegions = filters.regions ?? [];
  renderRegionOptions();
  sourceTypeFilter.innerHTML = [`<option value="">${escapeHtml(t('すべての発信元'))}</option>`,
    ...(filters.sourceTypes ?? []).map(type => `<option value="${escapeHtml(type)}">${escapeHtml(typeLabel(type))}</option>`)].join('');
}

/** 選んだ分野・地域に合わせて、タブと地域の選択肢を作り直す */
async function reloadFilters() {
  const filters = await fetch('/api/filters').then(r => r.json());
  renderFilterOptions(filters);
  renderTabs(filters.categories);
  // 対象外になった地域が選ばれたままにならないようにする
  for (const [tab, region] of Object.entries(state.subgroupByTab)) {
    if (region && !filters.regions.includes(region)) delete state.subgroupByTab[tab];
  }
  syncFilterControls();
}

function syncFilterControls() {
  subgroupFilter.value = state.subgroupByTab[state.tab] ?? '';
  sourceTypeFilter.value = state.sourceTypeByTab[state.tab] ?? '';
}

tabsEl.addEventListener('click', (event) => {
  const tab = event.target.closest('.tab');
  if (tab) selectTab(tab.dataset.tab);
});

/**
 * 横スクロールの帯（タブ・絞り込み）で、左右に隠れたものがあるかを more-start / more-end で示す。
 * 中身の入れ替え（タブの作り直し）や文字幅の変化（フォントの読み込み・言語の切り替え）でも付け直す
 */
function watchOverflow(el) {
  if (!window.ResizeObserver) return;
  const update = () => {
    const hidden = el.scrollWidth - el.clientWidth;
    el.classList.toggle('more-start', el.scrollLeft > 1);
    el.classList.toggle('more-end', el.scrollLeft < hidden - 1);
  };
  const sizes = new ResizeObserver(update);
  const observeAll = () => {
    sizes.disconnect();
    [el, ...el.children].forEach(child => sizes.observe(child));
  };
  new MutationObserver(() => { observeAll(); update(); }).observe(el, { childList: true });
  el.addEventListener('scroll', update, { passive: true });
  observeAll();
}

watchOverflow(tabsEl);
watchOverflow(document.querySelector('.filters'));
document.querySelectorAll('.tabs-arrow').forEach(button => button.addEventListener('click', () => {
  tabsEl.scrollBy({ left: Number(button.dataset.dir) * tabsEl.clientWidth * 0.7, behavior: 'smooth' });
}));

// ---------- 一覧 ----------

function cardSummary(item) {
  if (item.ai?.summary) {
    // 抽出型（本文の文をそのまま抜粋）と、生成モデルによる要約を区別して表示する
    const mark = item.ai.method === 'llm'
      ? `<span class="ai-mark">${ICONS.sparkle.replace('<svg', '<svg width="11" height="11"')}${escapeHtml(t('AI要約'))}</span>`
      : `<span class="ai-mark is-extract">${escapeHtml(t('要約'))}</span>`;
    return `<p class="card-summary">${mark}${escapeHtml(item.ai.summary)}</p>`;
  }
  return item.summary ? `<p class="card-summary">${escapeHtml(item.summary)}</p>` : '';
}

// どの関心トピックに一致したか（「なぜこの記事が表示されているか」）を示す
function matchChips(item) {
  if (!item.matches?.length) return '';
  return `<span class="match-chips" aria-label="${escapeHtml(t('関心: {topics}', { topics: listJoin(item.matches.map(m => t(m.label))) }))}">${
    item.matches.slice(0, 3).map(match => (match.via === 'semantic'
      // キーワードは含まないが、内容が関心に近いと判定された記事
      ? `<span class="match-chip is-semantic" title="${escapeHtml(t('キーワードではなく内容の近さで一致'))}">${escapeHtml(t(match.label))}</span>`
      : `<span class="match-chip">${escapeHtml(t(match.label))}</span>`)).join('')
  }</span>`;
}

// 同じ話題の発表・報道がまとめられている場合、「ほか◯件」と主な発信元を示す
function relatedLine(item) {
  const related = item.related ?? [];
  if (!related.length) return '';
  const others = [...new Set(related.map(r => t(r.sourceName)).filter(name => name !== t(item.sourceName)))];
  const sources = others.length ? `${formatList(others.slice(0, 2))}${others.length > 2 ? t(' など') : ''}` : t('同じ発信元の続報');
  return `<div class="related-line">${ICONS.stack}<span class="related-count">${escapeHtml(t('関連 {n}件', { n: related.length }))}</span><span class="related-sources">${escapeHtml(sources)}</span></div>`;
}

// ---------- ブリーフィング（マイニュースの先頭） ----------

function showBriefing() {
  return isForYou() && !state.keyword && !state.subgroupByTab[state.tab] && !state.sourceTypeByTab[state.tab];
}

function renderBriefing(briefing) {
  if (!briefing?.stories?.length) return '';
  const period = briefing.windowHours <= 24 ? t('過去24時間') : briefing.windowHours <= 72 ? t('過去{n}時間', { n: briefing.windowHours }) : t('過去{n}日間', { n: Math.round(briefing.windowHours / 24) });
  const title = escapeHtml(briefing.windowHours <= 24 ? t('今日のブリーフィング') : t('最近のブリーフィング'));
  return `
    <section class="briefing" aria-label="${title}">
      <div class="briefing-head">
        <span class="briefing-kicker">BRIEFING</span>
        <h2 class="briefing-title">${title}</h2>
        <p class="briefing-sub">${escapeHtml(t('{period}に、あなたの関心に一致した {n}件の話題から', { period, n: briefing.storyCount }))}</p>
      </div>
      <ol class="briefing-list">
        ${briefing.stories.map((story, index) => `
          <li>
            <a class="briefing-item" href="#/article/${encodeURIComponent(story.id)}" data-id="${escapeHtml(story.id)}">
              <span class="briefing-num" aria-hidden="true">${index + 1}</span>
              <span class="briefing-body">
                <span class="briefing-item-title">${escapeHtml(story.title)}</span>
                ${story.line ? `<span class="briefing-line">${escapeHtml(story.line)}</span>` : ''}
                <span class="briefing-meta">${escapeHtml(t(story.sourceName))}${story.related?.length ? escapeHtml(t(' ほか{n}件', { n: story.related.length })) : ''} · ${escapeHtml(formatRelative(story.publishedAt))}${matchChips(story)}</span>
              </span>
            </a>
          </li>`).join('')}
      </ol>
      ${briefing.topics?.length ? `
        <div class="briefing-topics" aria-label="${escapeHtml(t('関心トピックごとの話題数'))}">
          ${briefing.topics.map(topic => `<span class="briefing-topic">${escapeHtml(t(topic.label))} <b>${topic.count}</b></span>`).join('')}
        </div>` : ''}
    </section>
  `;
}

async function fetchBriefing() {
  try {
    const response = await fetch('/api/briefing');
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function renderHero(item) {
  const category = primaryCategory(item);
  const summary = item.ai?.summary || item.summary;
  return `
    <div class="hero-wrap">
    <a class="hero${isRead(item) ? ' is-read' : ''}" href="#/article/${encodeURIComponent(item.id)}" data-id="${escapeHtml(item.id)}" data-cat="${escapeHtml(category)}">
      <img src="${escapeHtml(articleImage(item))}" alt="" referrerpolicy="no-referrer" data-fallback="hero">
      <div class="hero-body">
        <span class="cat-pill">${escapeHtml(t(category))}${escapeHtml(sep())}${escapeHtml(t(item.subgroup))}</span>
        <h2 class="hero-title">${escapeHtml(displayTitle(item))}</h2>
        ${summary ? `<p class="hero-summary">${escapeHtml(summary)}</p>` : ''}
        <div class="hero-meta">${escapeHtml(t(item.sourceName))} · ${escapeHtml(formatRelative(item.publishedAt))}${item.matches?.length ? ` · ${escapeHtml(formatList(item.matches.map(m => t(m.label))))}` : ''}</div>
      </div>
    </a>
    ${aiShareButton(item, 'is-on-image')}
    ${interestButton(item, 'is-on-image')}
    </div>
  `;
}

/** 記事を、使っている AI（Claude・ChatGPT・Gemini など）に渡すボタン（サンプル記事には出さない）。カードの右下、「関心がない…」の左 */
function aiShareButton(item, extraClass = '') {
  if (item.isSample) return '';
  const label = t('AIに共有');
  return `<button class="ai-share-button${extraClass ? ` ${extraClass}` : ''}" type="button" data-action="share-ai" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${ICONS.share}</button>`;
}

// ---------- 「AIに共有」 ----------
// 押すと、渡し先を選ぶ小さな画面を開く: Claude・ChatGPT は文を入れた状態で開き、Gemini は（文を入れて開けないので）コピーしてから開く。
// 「その他のアプリ」は OS の共有シート、「コピーだけする」は文のコピー。本文は含まない（見出し・発信元・日付・URL。メモは渡さない）。
// 開くのは利用者が選んだときだけで、Sivree が AI に送ることはない

/** 渡し先。prefill は、文を URL に入れて開ける先（2026-11-17 に実機で確認: Claude・ChatGPT は入力欄に入るだけで送信されない。Gemini は無視される） */
const AI_TARGETS = [
  { id: 'claude', name: 'Claude', open: 'https://claude.ai/new', prefill: 'https://claude.ai/new?q=' },
  { id: 'chatgpt', name: 'ChatGPT', open: 'https://chatgpt.com/', prefill: 'https://chatgpt.com/?q=' },
  { id: 'gemini', name: 'Gemini', open: 'https://gemini.google.com/app', prefill: '' }
];
/** URL が長すぎるときは、文を入れずに開いてコピーに切り替える（記事1件なら、ふつうここには届かない） */
const AI_URL_LIMIT = 6000;

let aiSheet = null;

function aiText(record) {
  return SivreeSaved.formatCitations([{ ...record, note: '' }], 'ai', citeContext());
}

/** 渡し先を開くリンクと、文を入れられるか */
function aiTargetLink(target, text) {
  const url = target.prefill ? `${target.prefill}${encodeURIComponent(text)}` : '';
  if (url && url.length <= AI_URL_LIMIT) return { href: url, copy: false };
  return { href: target.open, copy: true };
}

function shareToAi(record, trigger) {
  if (!record) { showToast(t('コピーできませんでした')); return; }
  if (aiSheet) return;
  aiSheet = { record, text: aiText(record), trigger };
  const root = document.createElement('div');
  root.id = 'aiSheet';
  root.className = 'sheet-backdrop';
  root.addEventListener('click', handleAiClick);
  document.body.appendChild(root);
  document.body.classList.add('has-sheet');
  renderAiSheet();
}

function closeAiSheet(restoreFocus = true) {
  const trigger = aiSheet?.trigger;
  aiSheet = null;
  document.getElementById('aiSheet')?.remove();
  document.body.classList.remove('has-sheet');
  if (restoreFocus && trigger?.isConnected) trigger.focus();
}

function renderAiSheet() {
  const root = document.getElementById('aiSheet');
  if (!aiSheet || !root) return;
  const links = AI_TARGETS.map((target) => {
    const { href, copy } = aiTargetLink(target, aiSheet.text);
    const note = copy ? t('文をコピーしてから開きます。貼り付けてください。') : t('文を入れた状態で開きます。');
    return `<a class="sheet-option" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-ai="${target.id}"${copy ? ' data-ai-copy' : ''}>
      <strong>${escapeHtml(target.name)}</strong><small>${escapeHtml(note)}</small>
    </a>`;
  });
  const share = typeof navigator.share === 'function'
    ? `<button class="sheet-option" type="button" data-ai-action="share"><strong>${escapeHtml(t('その他のアプリ'))}</strong><small>${escapeHtml(t('共有シートから、使っているアプリを選びます。'))}</small></button>` : '';
  const copy = `<button class="sheet-option" type="button" data-ai-action="copy"><strong>${escapeHtml(t('コピーだけする'))}</strong><small>${escapeHtml(t('この文をコピーします。'))}</small></button>`;
  root.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="aiSheetTitle">
      <div class="sheet-head">
        <h2 id="aiSheetTitle">${escapeHtml(t('AIに共有'))}</h2>
        <button class="icon-button" type="button" data-ai-action="close" aria-label="${escapeHtml(t('閉じる'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <p class="sheet-article">${escapeHtml(aiSheet.record.title)}</p>
      ${links.join('')}${share}${copy}
    </div>`;
  root.querySelector('.sheet-option')?.focus();
}

async function handleAiClick(event) {
  const sheet = aiSheet;
  if (!sheet) return;
  if (event.target.id === 'aiSheet') { closeAiSheet(); return; }
  const link = event.target.closest('[data-ai]');
  if (link) {
    // 開くのはリンク自体（タップの中で開くので、ブロックされない）。文を入れられない先は、先にコピーしておく
    if (link.hasAttribute('data-ai-copy')) {
      const target = AI_TARGETS.find(entry => entry.id === link.dataset.ai);
      copyText(sheet.text, t('文をコピーしました。{name}に貼り付けてください。', { name: target?.name ?? '' }));
    }
    setTimeout(() => closeAiSheet(false), 0);
    return;
  }
  const button = event.target.closest('[data-ai-action]');
  if (!button) return;
  const action = button.dataset.aiAction;
  if (action === 'close') closeAiSheet();
  else if (action === 'copy') {
    closeAiSheet(false);
    await copyText(sheet.text, t('AIに渡す文をコピーしました'));
  } else if (action === 'share') {
    closeAiSheet(false);
    try {
      await navigator.share({ text: sheet.text });
    } catch (error) {
      // 共有シートを閉じただけ（取り消し）なら何もしない。それ以外はコピーに切り替える
      if (error?.name !== 'AbortError') await copyText(sheet.text, t('AIに渡す文をコピーしました'));
    }
  }
}

// ---------- ホーム画面に追加 ----------

// 対応するブラウザ（Android の Chrome など）は、追加の確認画面を出すための合図を送ってくる。取っておいて、ボタンのタップの中で出す
let installPrompt = null;
let installSheet = null;

const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)').matches) || navigator.standalone === true;
const isPhone = () => Boolean(window.matchMedia?.('(pointer: coarse)').matches) && Math.min(screen.width, screen.height) < 600;

/** 追加の手順が違う環境の区別。in-app はほかのアプリの中のブラウザ */
function installPlatform() {
  const ua = navigator.userAgent;
  // iPad は Mac を名乗るので、タッチできるかで見分ける
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (/\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|LinkedInApp|Twitter|\bGSA\/|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua))) return 'in-app';
  if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'ios-other' : 'ios-safari';
  return /Android/.test(ua) ? 'android' : 'other';
}

/** 追加の手段があるか。スマートフォンと iPad では手順を案内でき、パソコンではブラウザが合図を送ったときだけ */
function canOfferInstall() {
  if (isStandalone()) return false;
  return Boolean(installPrompt) || isPhone() || installPlatform().startsWith('ios');
}

function installDismissed() {
  try { return Boolean(localStorage.getItem(INSTALL_DISMISSED_KEY)); } catch { return true; }
}

function dismissInstallCard() {
  try { localStorage.setItem(INSTALL_DISMISSED_KEY, new Date().toISOString()); } catch { /* 保存できなければ今回だけ閉じる */ }
  document.getElementById('installCard')?.remove();
}

/**
 * スマートフォンのブラウザで2回目以降に開いたとき、一覧の上にカードを出す。閉じるか追加するまで出し続ける。
 * 一覧を読み始めた後にカードがずれないよう、最初の記事を表示する前に置く
 */
function showInstallCard() {
  if (document.getElementById('installCard') || lastVisit === 0 || !isPhone() || !canOfferInstall() || installDismissed()) return;
  const card = document.createElement('section');
  card.id = 'installCard';
  card.className = 'install-card';
  card.setAttribute('aria-labelledby', 'installCardTitle');
  card.innerHTML = `
    <img src="${escapeHtml(new URL('icon-192.png', appAssetBase).href)}" alt="" width="44" height="44">
    <div class="install-card-text">
      <strong id="installCardTitle">${escapeHtml(t('ホーム画面に追加'))}</strong>
      <span>${escapeHtml(t('ブラウザを開かずに、アイコンから起動できます。'))}</span>
    </div>
    <button class="install-card-add" type="button" data-install="open">${escapeHtml(t('追加'))}</button>
    <button class="icon-button install-card-close" type="button" data-install="dismiss" aria-label="${escapeHtml(t('閉じる'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  card.addEventListener('click', (event) => {
    const button = event.target.closest('[data-install]');
    if (!button) return;
    if (button.dataset.install === 'dismiss') dismissInstallCard();
    else startInstall(button);
  });
  listView.prepend(card);
}

/** 表示言語を切り替えたときなど、出ているカードを作り直す */
function refreshInstallCard() {
  if (!document.getElementById('installCard')) return;
  document.getElementById('installCard').remove();
  showInstallCard();
}

/** 確認画面を出せるブラウザではそのまま出し、出せない環境では手順を見せる */
async function startInstall(trigger) {
  if (!installPrompt) { openInstallSheet(trigger); return; }
  const prompt = installPrompt;
  installPrompt = null; // 合図は一度しか使えない
  try {
    prompt.prompt(); // タップの中で呼ぶ必要があるので、この前に await を置かない
    const choice = await prompt.userChoice;
    if (choice?.outcome === 'accepted') dismissInstallCard();
  } catch {
    openInstallSheet(trigger);
  }
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  const section = settingsView.querySelector('.install-section');
  if (section) section.hidden = false;
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  dismissInstallCard();
  closeInstallSheet(false);
  const section = settingsView.querySelector('.install-section');
  if (section) section.hidden = true;
});

function openInstallSheet(trigger) {
  if (installSheet) return;
  const platform = installPlatform();
  installSheet = { platform, trigger, profileText: '' };
  const root = document.createElement('div');
  root.id = 'installSheet';
  root.className = 'sheet-backdrop';
  root.addEventListener('click', handleInstallClick);
  document.body.appendChild(root);
  document.body.classList.add('has-sheet');
  renderInstallSheet();
  // iPhone はタップの中で待ちを挟むとコピーできないので、設定は先に読んでおく
  const sheet = installSheet;
  if (platform.startsWith('ios') && !state.needsOnboarding) {
    fetch('/api/profile').then(response => (response.ok ? response.json() : null)).then((profile) => {
      if (!profile || installSheet !== sheet) return;
      sheet.profileText = JSON.stringify(profile);
      const button = root.querySelector('[data-install-action="copy-settings"]');
      if (button) button.disabled = false;
    }).catch(() => {});
  }
}

function closeInstallSheet(restoreFocus = true) {
  const trigger = installSheet?.trigger;
  installSheet = null;
  document.getElementById('installSheet')?.remove();
  document.body.classList.remove('has-sheet');
  if (restoreFocus && trigger?.isConnected) trigger.focus();
}

const SHARE_ICON = '<svg class="install-share-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

function renderInstallSheet() {
  const root = document.getElementById('installSheet');
  if (!installSheet || !root) return;
  const { platform } = installSheet;
  const steps = list => `<ol class="install-steps">${list.map(step => `<li>${step}</li>`).join('')}</ol>`;
  const text = key => escapeHtml(t(key));
  let body;
  if (platform.startsWith('ios')) {
    const carry = state.needsOnboarding ? '' : `
      <section class="install-carry">
        <h3>${text('先に設定をコピー')}</h3>
        <p>${text('ホーム画面版には、今の設定と保存した記事が引き継がれないことがあります。コピーしておくと、最初の画面の「貼り付けて復元」で戻せます。読んだ記事の履歴は引き継がれません。')}</p>
        <button class="secondary-button" type="button" data-install-action="copy-settings" ${installSheet.profileText ? '' : 'disabled'}>${text('設定をコピー')}</button>
      </section>
      <h3>${text('次に、ホーム画面に追加')}</h3>`;
    const share = platform === 'ios-safari'
      ? text('Safari の共有ボタンを押します。見当たらないときは「…」の中にあります。')
      : text('ブラウザの共有ボタンを押します。');
    body = `${carry}${steps([`${share} ${SHARE_ICON}`, text('「ホーム画面に追加」を選びます。見当たらないときは一覧を下へ送るか「もっと見る」を押します。'), text('右上の「追加」を押します。')])}`;
  } else if (platform === 'in-app') {
    body = `
      <p class="sheet-hint">${text('このアプリの中のブラウザからは、追加できないことがあります。アドレスをコピーして、Safari（Android は Chrome）で開いてください。')}</p>
      <button class="primary-action install-wide" type="button" data-install-action="copy-url">${text('アドレスをコピー')}</button>`;
  } else {
    body = steps([text('ブラウザのメニュー（⋮ や ≡）を開きます。'), text('「ホーム画面に追加」か「アプリをインストール」を選びます。')]);
  }
  root.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="installSheetTitle">
      <div class="sheet-head">
        <h2 id="installSheetTitle">${text('ホーム画面に追加')}</h2>
        <button class="icon-button" type="button" data-install-action="close" aria-label="${text('閉じる')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      ${body}
    </div>`;
  root.querySelector('[data-install-action="close"]')?.focus();
}

function handleInstallClick(event) {
  if (!installSheet) return;
  if (event.target.id === 'installSheet') { closeInstallSheet(); return; }
  const action = event.target.closest('[data-install-action]')?.dataset.installAction;
  if (action === 'close') closeInstallSheet();
  else if (action === 'copy-settings') copyText(installSheet.profileText, t('設定をコピーしました'));
  else if (action === 'copy-url') copyText(new URL(location.pathname, location.href).href, t('アドレスをコピーしました'));
}

/** 記事の「関心がない…」を開くボタン（サンプル記事には出さない） */
function interestButton(item, extraClass = '') {
  if (item.isSample) return '';
  const label = t('関心がない…');
  return `<button class="interest-button${extraClass ? ` ${extraClass}` : ''}" type="button" data-action="interest-menu" data-id="${escapeHtml(item.id)}" aria-haspopup="dialog" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${ICONS.more}</button>`;
}

/**
 * 前回開いた時刻。30分以内に開き直したときは同じ訪問として扱い、新着の印が消えないようにする。
 * 初めての訪問は 0（印は付けない）。端末の中にだけ保存する
 */
const lastVisit = (() => {
  const now = Date.now();
  try {
    const saved = JSON.parse(localStorage.getItem(VISIT_KEY)) ?? {};
    const sameVisit = saved.current && now - saved.current < VISIT_GAP;
    const record = sameVisit ? { prev: saved.prev ?? 0, current: now } : { prev: saved.current ?? 0, current: now };
    localStorage.setItem(VISIT_KEY, JSON.stringify(record));
    return record.prev;
  } catch {
    return 0;
  }
})();

function isNewSinceVisit(item) {
  return lastVisit > 0 && Date.parse(item.publishedAt) > lastVisit;
}

/**
 * 読んだ記事の履歴（新しい順・最大 READ_LIMIT 件）。掲載期間が過ぎても見つけ直せるよう、見出し・発信元・URL も残す。
 * 端末の中にだけ記録し、設定のコピーやドライブ同期には含めない
 */
let readHistory = (() => {
  try {
    const list = JSON.parse(localStorage.getItem(READ_KEY));
    return Array.isArray(list) ? list.filter(entry => typeof entry?.id === 'string') : [];
  } catch {
    return [];
  }
})();
let readIds = new Set(readHistory.map(entry => entry.id));

function storeReadHistory() {
  readIds = new Set(readHistory.map(entry => entry.id));
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(readHistory));
  } catch {
    // 保存できなくても、記事を読む操作は止めない
  }
}

function markRead(item) {
  if (!item || item.isSample) return;
  const entry = {
    id: item.id, title: item.title, headline: item.ai?.headlineJa || '', source: item.sourceName,
    url: safeUrl(item.sourceUrl), publishedAt: item.publishedAt, readAt: new Date().toISOString()
  };
  readHistory = [entry, ...readHistory.filter(old => old.id !== item.id)].slice(0, READ_LIMIT);
  storeReadHistory();
}

const isRead = item => readIds.has(item.id);

/** 本文の代わりになる文（要約・配信文）が無く、開いても見出しとリンクしか出ない記事 */
const headlineOnly = item => !item.isSample && !item.ai?.summary && !item.summary;

const DOCUMENT_KIND_LABELS = {
  'proposed-rule': '規則案', 'consumer-protection': '消費者保護',
  'regulatory-policy': '規制方針', 'enforcement': '執行・処分',
  'supervisory-guidance': '監督文書', 'tax-bulletin': '税務通達集',
  'aml-guidance': 'AML注意喚起', 'sanctions-update': '制裁更新'
};
function documentBadge(item) {
  const label = DOCUMENT_KIND_LABELS[item.documentKind];
  return label ? `<span class="source-badge">${escapeHtml(t(label))}</span>` : '';
}

function renderCard(item) {
  const category = primaryCategory(item);
  const image = articleImage(item);
  const media = image
    ? `<img class="thumb" src="${escapeHtml(image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="thumb" data-initials="${escapeHtml(sourceInitials(t(item.sourceName)))}">`
    : `<div class="thumb-placeholder" aria-hidden="true">${escapeHtml(sourceInitials(t(item.sourceName)))}</div>`;

  // 「関心がない…」のボタンはリンクの外に置く（リンクの中にボタンは置けず、押すと記事が開いてしまう）
  return `
    <div class="card-wrap">
    <a class="card${isRead(item) ? ' is-read' : ''}" href="#/article/${encodeURIComponent(item.id)}" data-id="${escapeHtml(item.id)}" data-cat="${escapeHtml(category)}">
      <div class="card-body">
        <div class="card-meta">
          <span class="cat-label">${item.isSample ? escapeHtml(t('サンプル')) : `${escapeHtml(t(category))}${escapeHtml(sep())}${escapeHtml(t(item.subgroup))}`}</span>
          <span class="sep" aria-hidden="true"></span>
          <span class="source">${escapeHtml(t(item.sourceName))}</span>
          ${typeBadge(item.sourceType) ? `<span class="source-badge">${escapeHtml(typeBadge(item.sourceType))}</span>` : ''}
        </div>
        <h3 class="card-title">${escapeHtml(displayTitle(item))}</h3>
        ${cardSummary(item)}
        <div class="card-foot">
          ${isRead(item) ? `<span class="visually-hidden">${escapeHtml(t('既読'))}</span>` : ''}
          ${documentBadge(item)}
          ${headlineOnly(item) ? `<span class="headline-only-badge">${escapeHtml(t('見出しのみ'))}</span>` : ''}
          ${isNewSinceVisit(item) ? `<span class="new-badge">${escapeHtml(t('新着'))}</span>` : ''}
          <time datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(formatRelative(item.publishedAt))}</time>
          ${isSaved(item.id) ? `<span class="saved-mark" role="img" aria-label="${escapeHtml(t('保存済み'))}">${bookmarkIcon(true)}</span>` : ''}
          ${matchChips(item)}
        </div>
        ${relatedLine(item)}
      </div>
      ${media}
    </a>
    ${aiShareButton(item)}
    ${interestButton(item)}
    </div>
  `;
}

// 日付の見出しを挟みながら記事を並べる。lastDay には直前に描画した日付を渡す
// 先頭付近（上位6件）で最初に画像がある記事を、トップのヒーローカードにする
function renderItems(items, lastDay, withHero) {
  let html = '';
  let currentDay = lastDay;
  const heroIndex = withHero ? items.slice(0, 6).findIndex(item => articleImage(item)) : -1;
  if (heroIndex >= 0) html += renderHero(items[heroIndex]);

  items.forEach((item, index) => {
    if (index === heroIndex) return;
    const key = dayKey(item.publishedAt);
    // マイニュースは関連度順のため、日付の見出しは付けない
    if (!isForYou() && key !== currentDay) {
      const label = dayLabel(item.publishedAt);
      html += `<h2 class="day-heading">${escapeHtml(label.main)}${label.sub ? `<small>${escapeHtml(label.sub)}</small>` : ''}</h2>`;
      currentDay = key;
    }
    html += renderCard(item);
  });
  return { html, lastDay: currentDay };
}

let lastRenderedDay = null;

function renderNews() {
  if (!state.items.length) {
    const sourceType = state.sourceTypeByTab[state.tab];
    const subgroup = state.subgroupByTab[state.tab];
    const tabLabel = isForYou() ? t('マイニュース') : state.tab ? t(state.tab) : t('すべてのカテゴリ');
    const scope = [tabLabel, subgroup && t(subgroup), sourceType && typeLabel(sourceType)].filter(Boolean).join(sep());
    // 設定へのリンクだけは HTML のまま差し込む（文言は固定で、利用者の入力は含まない）
    const settingsLink = `<a href="#/settings">${escapeHtml(t('設定'))}</a>`;
    newsList.innerHTML = state.keyword
      ? `<div class="empty-state"><strong>${escapeHtml(t('「{keyword}」に一致する記事はありません', { keyword: state.keyword }))}</strong>${escapeHtml(t('別のキーワードをお試しください。'))}</div>${renderElsewhere()}`
      : isForYou()
        ? `<div class="empty-state"><strong>${escapeHtml(t('関心に一致する記事がまだありません'))}</strong>${escapeHtml(t('{link}で関心トピックやキーワードを追加できます。', { link: '\u0000' })).replace('\u0000', settingsLink)}</div>`
        : `<div class="empty-state"><strong>${escapeHtml(t('まだ記事がありません'))}</strong>${escapeHtml(t('{scope}の新しい発表が出ると、ここに表示されます。', { scope }))}</div>`;
    moreButton.hidden = true;
    updateEndNote();
    return;
  }

  const briefingHtml = showBriefing() ? renderBriefing(state.briefing) : '';
  const rendered = renderItems(state.items, null, !state.keyword && !briefingHtml);
  lastRenderedDay = rendered.lastDay;
  newsList.innerHTML = briefingHtml
    ? `${briefingHtml}<h2 class="day-heading">${escapeHtml(t('すべてのマイニュース'))}</h2>${rendered.html}`
    : `${renderElsewhere()}${rendered.html}`;
  moreButton.hidden = state.items.length >= state.total;
  updateEndNote();
}

const SEARCH_SOURCE_LIMIT = 5;

/**
 * 検索中に、いまのタブの外にある一致を案内する。
 * 「すべて」のほうが多ければ切り替えのボタンを、オフの情報源・候補に一致があれば、その場でオンにするボタンを出す
 */
function renderElsewhere() {
  const found = state.keyword ? state.elsewhere : null;
  if (!found) return '';
  const inAll = state.tab === ALL_TAB && !state.subgroupByTab[ALL_TAB] && !state.sourceTypeByTab[ALL_TAB];
  const showAll = !inAll && found.all > state.total;
  const sources = found.sources.slice(0, SEARCH_SOURCE_LIMIT);
  const more = found.sources.length - sources.length;
  if (!showAll && !sources.length) return '';
  return `
    <section class="search-elsewhere">
      ${showAll ? `<button class="search-all" type="button" data-action="search-all">${escapeHtml(t('「すべて」で探す（{n}件）', { n: found.all.toLocaleString(locale()), count: found.all }))}</button>` : ''}
      ${sources.length ? `
        <h2 class="search-elsewhere-head">${escapeHtml(t('オフの情報源にも一致する記事があります'))}</h2>
        <ul class="search-sources">
          ${sources.map(source => `
            <li class="search-source">
              <span class="search-source-meta">
                <span class="source-name">${escapeHtml(t(source.sourceName))}</span>
                <span class="source-desc">${escapeHtml([t(source.label) !== t(source.sourceName) ? t(source.label) : '', t(source.subgroup), t('{n}件', { n: source.count, count: source.count })].filter(Boolean).join(sep()))}</span>
              </span>
              <button class="secondary-button" type="button" data-enable-source="${escapeHtml(source.id)}" aria-label="${escapeHtml(t('{name}をオンにする', { name: t(source.label) }))}">${escapeHtml(t('オンにする'))}</button>
            </li>
          `).join('')}
        </ul>
        ${more > 0 ? `<p class="search-elsewhere-more">${escapeHtml(t('ほか{n}の情報源', { n: more, count: more }))}</p>` : ''}
      ` : ''}
    </section>
  `;
}

async function fetchElsewhere(keyword) {
  if (!keyword) return null;
  try {
    const response = await fetch(`/api/search-elsewhere?${new URLSearchParams({ keyword })}`);
    return response.ok ? await response.json() : null;
  } catch {
    // 案内が出せなくても、検索結果はそのまま表示する
    return null;
  }
}

/** 検索で見つかったオフの情報源をオンにする。元に戻すと、オフにしたときと同じ状態に戻す */
async function enableSearchSource(id) {
  const source = state.elsewhere?.sources.find(entry => entry.id === id);
  if (!source) return;
  const setEnabled = enabled => profile => (enabled
    ? { ...profile, extraSources: source.candidate ? [...new Set([...(profile.extraSources ?? []), id])] : profile.extraSources, excludedSources: profile.excludedSources.filter(entry => entry !== id) }
    // 候補は extraSources から外す（excludedSources にも入れるのは、古い画面が保存しても移行で戻さないため）
    : { ...profile, extraSources: source.candidate ? (profile.extraSources ?? []).filter(entry => entry !== id) : profile.extraSources, excludedSources: [...new Set([...profile.excludedSources, id])] });
  try {
    await updateProfile(setEnabled(true));
    refreshNews(true);
    // 同じ発信元に複数の情報源がある（米連邦官報など）ので、名前は情報源ごとのラベルで示す
    showToast(t('{source}をオンにしました', { source: t(source.label) }), {
      label: t('元に戻す'),
      run: () => updateProfile(setEnabled(false)).then(() => refreshNews(true)).catch(() => showToast(t('保存できませんでした')))
    });
  } catch {
    renderNews();
    showToast(t('保存できませんでした'));
  }
}

function searchAll() {
  state.subgroupByTab[ALL_TAB] = '';
  state.sourceTypeByTab[ALL_TAB] = '';
  if (state.tab !== ALL_TAB) { selectTab(ALL_TAB); return; }
  syncFilterControls();
  saveListState();
  refreshNews();
}

// 最後まで表示したら「ここまで」と伝える（終わりのある体験）
function updateEndNote() {
  endNote.hidden = !(state.items.length > 0 && state.items.length >= state.total);
}

function renderSkeleton() {
  newsList.innerHTML = Array.from({ length: 6 }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-lines">
        <div class="skeleton skeleton-line" style="width: 30%"></div>
        <div class="skeleton skeleton-line" style="width: 95%"></div>
        <div class="skeleton skeleton-line" style="width: 75%"></div>
        <div class="skeleton skeleton-line" style="width: 20%"></div>
      </div>
      <div class="skeleton" style="width: 92px; height: 92px; border-radius: 14px"></div>
    </div>
  `).join('');
  moreButton.hidden = true;
  endNote.hidden = true;
}

async function fetchNewsPage(offset) {
  const params = new URLSearchParams({ offset: String(offset), limit: String(PAGE_SIZE) });
  const subgroup = state.subgroupByTab[state.tab];
  if (isForYou()) params.set('forYou', '1');
  else if (state.tab) params.set('category', state.tab);
  if (subgroup) params.set('subgroup', subgroup);
  const sourceType = state.sourceTypeByTab[state.tab];
  if (sourceType) params.set('sourceType', sourceType);
  if (state.keyword) params.set('keyword', state.keyword);

  const response = await fetch(`/api/news?${params.toString()}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const items = await response.json();
  items.forEach(item => itemsById.set(item.id, item));
  return { items, total: Number(response.headers.get('X-Total-Count') ?? items.length) };
}

function updateStatus() {
  const sampleOnly = state.items.length > 0 && state.items.every(item => item.isSample);
  status.textContent = sampleOnly
    ? t('公式フィードを取得できなかったため、サンプルを表示しています')
    : `${t('{n}件', { n: state.total.toLocaleString(locale()), count: state.total })}${state.keyword ? t('・「{keyword}」', { keyword: keywordInput.value.trim() || state.keyword }) : ''}${updatedLabel()}`;
}

/** データを最後に取り込んだ時刻（静的版のみ）。古いままになっていないことを示す */
function updatedLabel() {
  const ago = state.config?.generatedAt ? formatRelative(state.config.generatedAt) : '';
  return ago ? `${sep()}${t('更新: {time}', { time: ago })}` : '';
}

// Last successful list display; update checks use a separate clock.
let lastDataLoad = Date.now();
const STALE_AFTER = 10 * 60 * 1000;
const appAssetBase = new URL('.', document.currentScript?.src || location.href);

function prepareOfflineShell() {
  if (state.config?.localPreview) { listView.dataset.shell = 'preview-disabled'; return; }
  if (!state.config?.static || !('serviceWorker' in navigator)) return;
  // Installation and update checks never block the readable list.
  const report = () => { listView.dataset.shell = navigator.serviceWorker.controller ? 'controlled' : 'uncontrolled'; };
  report();
  navigator.serviceWorker.addEventListener('controllerchange', report);
  void navigator.serviceWorker.register(new URL('sw.js', appAssetBase), { updateViaCache: 'none' }).catch(() => { listView.dataset.shell = 'unavailable'; });
}

/**
 * 公開済みの最新のデータを読み直して、一覧を更新する（ロゴを押したとき・しばらくぶりに戻ったとき）。
 * 静的版では、読み込み済みのデータを捨てて取り直させる（static-api の sivree:reload-data）
 */
const updateNewsButton = document.createElement('button');
updateNewsButton.type = 'button';
updateNewsButton.className = 'news-update-button secondary-button';
updateNewsButton.hidden = true;
updateNewsButton.addEventListener('click', () => reloadData());
listView.append(updateNewsButton);

/**
 * 開いた（または戻ってきた）直後で、まだ何も操作していなければ、届いた新しい記事にそのまま切り替える。
 * 読み始めた後は一覧を入れ替えず、これまでどおりボタンを押したときだけ切り替える
 */
const AUTO_ADOPT_WINDOW = 20_000;
let untouchedSince = Date.now();
for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
  window.addEventListener(type, () => { untouchedSince = 0; }, { capture: true, passive: true });
}
window.addEventListener('scroll', () => { if (window.scrollY > 40) untouchedSince = 0; }, { passive: true });
const untouchedList = () => untouchedSince > 0 && Date.now() - untouchedSince < AUTO_ADOPT_WINDOW
  && !listView.hidden && !state.needsOnboarding && window.scrollY <= 40;

window.addEventListener('sivree:update-available', () => {
  if (untouchedList()) { reloadData(); return; }
  updateNewsButton.textContent = t('新しい記事があります');
  updateNewsButton.hidden = false;
});
let lastUpdateCheck = Date.now();
async function checkForUpdates() {
  lastUpdateCheck = Date.now();
  try { await fetch('/api/updates'); } catch { /* Keep the current list when offline. */ }
}
let refreshingData = false;
async function reloadData() {
  if (refreshingData) return;
  refreshingData = true;
  updateNewsButton.disabled = true;
  try {
    await checkForUpdates();
    ++requestSeq;
    window.dispatchEvent(new Event('sivree:reload-data'));
    state.config = await fetch('/api/config').then(r => { if (!r.ok) throw new Error('config'); return r.json(); });
    await refreshNews(true);
    updateNewsButton.hidden = true;
  } catch { /* Keep the readable list and allow retry. */ }
  finally { refreshingData = false; updateNewsButton.disabled = false; }
}

async function refreshNews(preserve = false) {
  // 古いリクエストの応答が後から届いても、最新の結果を上書きしないようにする
  const seq = ++requestSeq;
  status.textContent = t('更新中…');
  if (!preserve || !state.items.length) renderSkeleton();

  try {
    const [page, briefing, elsewhere] = await Promise.all([fetchNewsPage(0), showBriefing() ? fetchBriefing() : null, fetchElsewhere(state.keyword)]);
    if (seq !== requestSeq) return;
    state.briefing = briefing;
    state.elsewhere = elsewhere;
    state.items = page.items;
    state.total = page.total;
    lastDataLoad = Date.now();
    renderNews();
    performance.mark?.('sivree:list-ready');
    // The static API defers its background downloads until the first list is visible.
    window.dispatchEvent(new Event('sivree:list-ready'));
    listView.dataset.readyMs = String(Math.round(performance.now()));
    updateStatus();
    if (preserve) window.scrollTo(0, 0);
  } catch (error) {
    if (seq !== requestSeq) return;
    if (preserve && state.items.length) { updateStatus(); throw error; }
    state.items = [];
    newsList.innerHTML = `<div class="empty-state"><strong>${escapeHtml(t('ニュースを読み込めませんでした'))}</strong>${escapeHtml(t('通信状況を確認して、ページを再読み込みしてください。'))}</div>`;
    status.textContent = '';
  }
}

async function loadMore() {
  if (state.loadingMore || state.items.length >= state.total) return;
  const seq = requestSeq;
  state.loadingMore = true;
  moreButton.textContent = t('読み込み中…');
  try {
    const page = await fetchNewsPage(state.items.length);
    if (seq !== requestSeq) return;
    state.items = [...state.items, ...page.items];
    state.total = page.total;
    const rendered = renderItems(page.items, lastRenderedDay, false);
    lastRenderedDay = rendered.lastDay;
    newsList.insertAdjacentHTML('beforeend', rendered.html);
    moreButton.hidden = state.items.length >= state.total;
    updateEndNote();
  } catch {
    // 失敗時はボタンから再試行できるようにする
  } finally {
    state.loadingMore = false;
    moreButton.textContent = t('さらに読み込む');
  }
}

moreButton.addEventListener('click', loadMore);

// 一覧の末尾が見えたら自動で続きを読み込む
if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting) && !listView.hidden && state.items.length) loadMore();
  }, { rootMargin: '600px 0px' }).observe(listEnd);
}

subgroupFilter.addEventListener('change', (event) => {
  state.subgroupByTab[state.tab] = event.target.value;
  saveListState();
  refreshNews();
});

sourceTypeFilter.addEventListener('change', (event) => {
  state.sourceTypeByTab[state.tab] = event.target.value;
  saveListState();
  refreshNews();
});

let keywordTimer;
keywordInput.addEventListener('input', (event) => {
  clearTimeout(keywordTimer);
  keywordTimer = setTimeout(() => {
    state.keyword = event.target.value.trim();
    refreshNews();
  }, 300);
});

searchToggle.addEventListener('click', () => {
  const open = searchBar.hidden;
  searchBar.hidden = !open;
  searchToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    keywordInput.focus();
  } else if (state.keyword) {
    keywordInput.value = '';
    state.keyword = '';
    refreshNews();
  }
});

newsList.addEventListener('click', (event) => {
  if (event.target.closest('[data-action="search-all"]')) { searchAll(); return; }
  const enable = event.target.closest('[data-enable-source]');
  if (enable) { enable.disabled = true; enableSearchSource(enable.dataset.enableSource); return; }
  const interest = event.target.closest('[data-action="interest-menu"]');
  if (interest) {
    openInterestSheet(itemsById.get(interest.dataset.id), interest);
    return;
  }
  const share = event.target.closest('[data-action="share-ai"]');
  if (share) {
    const item = itemsById.get(share.dataset.id);
    if (item) shareToAi(SivreeSaved.toSavedItem(item), share);
    return;
  }
  if (event.target.closest('.card, .hero, .briefing-item')) {
    listScrollY = window.scrollY;
    openedFromList = true;
  }
});

// ---------- 詳細 ----------

// サイト共通の OGP 画像（ロゴなど）は記事の内容を表さないため表示しない
function isGenericImage(url) {
  return /ogp|og_img|og-image|social-default|social-media-card|logo|default|title_j/i.test(url);
}

function renderAiCard(detail) {
  const { summary, summaryState, summaryError } = detail;

  if (summary) {
    const source = {
      article: t('発信元ページの本文'),
      pdf: t('発信元が公開した PDF 資料'),
      feed: t('発信元の配信文（本文を取得できなかったため）')
    }[summary.basis] ?? t('発信元の本文');
    const isLlm = summary.method === 'llm';
    const title = isLlm ? t('AI要約') : t('要約');
    const note = isLlm
      ? t('{source}のみをもとに、AI（{model}）が作成した要約です。誤りを含む可能性があるため、重要な内容は元記事でご確認ください。', { source, model: summary.model })
      : t('{source}から重要な文をそのまま抜き出しています（AI による書き換えはしていません）。', { source });
    const body = summary.summary
      ? `<p class="ai-summary">${escapeHtml(summary.summary)}</p>
        ${summary.keyPoints?.length ? `<ul class="ai-points">${summary.keyPoints.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul>` : ''}`
      : `<p class="ai-summary">${escapeHtml(t('発信元ページから、この記事の内容を読み取れませんでした。元記事でご確認ください。'))}</p>`;
    return `
      <section class="ai-card${isLlm ? '' : ' is-extract'}" aria-label="${escapeHtml(title)}">
        <div class="ai-card-head">${isLlm ? ICONS.sparkle : ICONS.quote}${escapeHtml(title)}</div>
        ${body}
        <p class="ai-note">${escapeHtml(note)}</p>
      </section>
    `;
  }

  if (summaryState === 'loading') {
    return `
      <section class="ai-card is-loading" aria-label="${escapeHtml(t('要約'))}" aria-busy="true">
        <div class="ai-card-head">${ICONS.sparkle}${escapeHtml(t('要約'))}</div>
        <p class="ai-summary">${escapeHtml(t('記事を読み込んで要約しています…'))}</p>
        <div class="ai-loading" aria-hidden="true">
          <div class="skeleton" style="width: 100%"></div>
          <div class="skeleton" style="width: 92%"></div>
          <div class="skeleton" style="width: 64%"></div>
        </div>
      </section>
    `;
  }

  if (summaryState === 'error') {
    return `
      <section class="ai-card is-info" aria-label="${escapeHtml(t('要約'))}">
        <div class="ai-card-head">${ICONS.sparkle}${escapeHtml(t('要約'))}</div>
        <p class="ai-summary">${escapeHtml(summaryError ? t(summaryError) : t('要約を作成できませんでした。'))}</p>
        <button class="retry-button" type="button" data-action="retry-summary">${escapeHtml(t('もう一度試す'))}</button>
      </section>
    `;
  }

  return '';
}

function renderExcerpt(detail) {
  const { item, content, summary } = detail;
  let body;
  if (!content) {
    body = '<div class="ai-loading" aria-hidden="true"><div class="skeleton" style="width: 100%"></div><div class="skeleton" style="width: 80%"></div></div>';
  } else if (content.paragraphs.length) {
    body = content.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('');
    if (content.truncated) body += `<p class="excerpt-more">${escapeHtml(t('続きは元記事でご覧ください。'))}</p>`;
  } else {
    const fallback = content.description || item.summary;
    if (!fallback && !summary && detail.summaryState !== 'loading' && content.status !== 'pdf') {
      // 開いてから空の欄を見せるのではなく、見出しとリンクだけの理由を先に示す（元記事のボタンは画面下に常に出ている）
      const reason = item.titleOnly
        ? t('この発信元は利用条件により、Sivree では見出しとリンクだけを表示しています。内容は元記事でご覧ください。')
        : t('発信元のページから本文を取り出せなかったため、見出しとリンクだけを表示しています。内容は元記事でご覧ください。');
      return `<p class="headline-only-note">${escapeHtml(reason)}</p>`;
    }
    const notice = content.status === 'pdf'
      ? t('発表資料は PDF で公開されています。')
      : t('発信元ページから本文を取得できませんでした。');
    body = `${fallback ? `<p>${escapeHtml(fallback)}</p>` : ''}<p class="excerpt-more">${notice}</p>`;
  }

  // 要約がある場合（または作成中）は、抜粋は補助的な情報なので閉じておく
  const open = !summary && detail.summaryState !== 'loading' && (Boolean(content) || detail.summaryState !== 'idle');
  return `
    <details class="excerpt" ${open ? 'open' : ''}>
      <summary>${escapeHtml(t('本文の冒頭（発信元より）'))}</summary>
      <div class="excerpt-body">${body}</div>
    </details>
  `;
}

// 同じ出来事についての、ほかの発信元の発表・報道
function renderRelated(related) {
  if (!related?.length) return '';
  return `
    <section class="related" aria-label="${escapeHtml(t('関連する発表・報道'))}">
      <h2 class="related-title">${escapeHtml(t('関連する発表・報道'))}</h2>
      <ul class="related-list">
        ${related.map(r => `
          <li>
            <a href="#/article/${encodeURIComponent(r.id)}">
              <span class="related-source">${escapeHtml(t(r.sourceName))}${typeBadge(r.sourceType) ? `<span class="source-badge">${escapeHtml(typeBadge(r.sourceType))}</span>` : ''} · ${escapeHtml(formatRelative(r.publishedAt))}</span>
              <span class="related-item-title">${escapeHtml(r.title)}</span>
            </a>
          </li>`).join('')}
      </ul>
    </section>
  `;
}

function renderDetail() {
  const detail = currentDetail;
  if (!detail) return;
  const { item, content, summary } = detail;
  const category = item.category;
  updateSaveButton(item);

  const contentImage = content?.imageUrl && !isGenericImage(content.imageUrl) ? safeUrl(content.imageUrl) : '';
  const image = imagesOn() ? (contentImage || safeUrl(item.imageUrl)) : '';
  const sourceUrl = safeUrl(item.sourceUrl);
  const headline = summary?.headlineJa || item.ai?.headlineJa || item.title;
  const showOriginal = headline !== item.title;

  detailView.dataset.cat = category;
  detailView.innerHTML = `
    <div class="detail-kicker">
      ${item.categories.map(c => `<span class="chip" data-cat="${escapeHtml(c)}">${escapeHtml(t(c))}</span>`).join('')}
      <span class="chip is-neutral">${escapeHtml(t(item.subgroup))}</span>
      ${documentBadge(item)}
      ${item.isSample ? `<span class="chip is-sample">${escapeHtml(t('サンプル（取得失敗時の表示）'))}</span>` : ''}
    </div>
    <h1 class="detail-title">${escapeHtml(headline)}</h1>
    ${showOriginal ? `<p class="detail-original" lang="en">${escapeHtml(t('原題: {title}', { title: item.title }))}</p>` : ''}
    <div class="byline" data-cat="${escapeHtml(category)}">
      <span class="byline-avatar" aria-hidden="true">${escapeHtml(sourceInitials(t(item.sourceName)))}</span>
      <span class="byline-text">
        <strong>${escapeHtml(t(item.sourceName))}</strong>
        <time datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(formatDateTime(item.publishedAt))}</time>
      </span>
    </div>
    ${item.isSample ? '' : renderDetailTools(item)}
    ${image ? `<figure class="detail-image"><img src="${escapeHtml(image)}" alt="" referrerpolicy="no-referrer" data-fallback="figure"></figure>` : ''}
    ${renderAiCard(detail)}
    ${renderExcerpt(detail)}
    ${renderRelated(detail.related)}
    <div class="tags">
      ${item.hashtags.map(tag => `<button class="tag" type="button" data-tag="${escapeHtml(tag)}" data-label="${escapeHtml(hashtagLabel(tag, item))}">${escapeHtml(hashtagLabel(tag, item))}</button>`).join('')}
    </div>
    ${item.isSample ? '' : `
      <div class="detail-actions">
        <button class="secondary-button" type="button" data-action="interest-menu" data-id="${escapeHtml(item.id)}" aria-haspopup="dialog">${escapeHtml(t('関心がない…'))}</button>
        <button class="secondary-button" type="button" data-action="hide-article">${escapeHtml(t('この記事を非表示'))}</button>
        <button class="secondary-button" type="button" data-action="follow-source">${escapeHtml(t('{source}をマイニュースに追加', { source: t(item.sourceName) }))}</button>
        <button class="secondary-button" type="button" data-action="mute-source">${escapeHtml(t('{source}をオフにする', { source: t(item.sourceName) }))}</button>
      </div>`}
    ${sourceUrl ? `
      <div class="read-bar">
        <a class="read-button" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">
          ${escapeHtml(t('元記事を読む（{source}）', { source: t(item.sourceName) }))}${ICONS.external}
        </a>
      </div>` : ''}
  `;
}

function isCurrentDetail(id) {
  return currentDetail?.id === id && location.hash === `#/article/${encodeURIComponent(id)}`;
}

async function loadSummary(id) {
  currentDetail.summaryState = 'loading';
  renderDetail();
  try {
    const response = await fetch(`/api/news/${encodeURIComponent(id)}/summary`);
    const data = await response.json().catch(() => ({}));
    if (!isCurrentDetail(id)) return;
    if (response.ok) {
      currentDetail.summary = data.summary;
      currentDetail.summaryState = 'done';
      // 一覧に戻ったときにも要約が表示されるよう反映する
      const known = itemsById.get(id);
      if (known) known.ai = { headlineJa: data.summary.headlineJa, summary: data.summary.summary, method: data.summary.method };
    } else {
      currentDetail.summaryState = 'error';
      currentDetail.summaryError = data.error;
    }
  } catch {
    if (!isCurrentDetail(id)) return;
    currentDetail.summaryState = 'error';
    currentDetail.summaryError = t('通信エラーのため要約を取得できませんでした。');
  }
  renderDetail();
}

async function showDetail(id) {
  document.body.classList.add('is-detail');
  document.body.classList.remove('is-onboarding');
  onboardingView.hidden = true;
  listView.hidden = true;
  settingsView.hidden = true;
  savedView.hidden = true;
  detailView.hidden = false;
  backButton.hidden = false;
  shareButton.hidden = false;
  saveButton.hidden = true;
  window.scrollTo(0, 0);

  const known = itemsById.get(id);
  currentDetail = { id, item: known, content: null, summary: null, summaryState: 'idle' };

  if (known) {
    markRead(known);
    renderDetail();
    document.title = `${displayTitle(known)} | Sivree`;
  } else {
    detailView.innerHTML = `<div class="empty-state">${escapeHtml(t('読み込み中…'))}</div>`;
  }

  try {
    const response = await fetch(`/api/news/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(response.status === 404 ? 'not-found' : `HTTP ${response.status}`);
    const data = await response.json();
    if (!isCurrentDetail(id)) return;

    itemsById.set(data.item.id, { ...known, ...data.item });
    Object.assign(currentDetail, { item: data.item, content: data.content, summary: data.summary, related: data.related ?? [] });
    document.title = `${data.summary?.headlineJa || data.item.title} | Sivree`;
    if (!known) markRead(data.item);

    if (data.summary) {
      currentDetail.summaryState = 'done';
      renderDetail();
    } else if (!data.item.isSample && !state.config?.static) {
      // 静的版の要約は公開データに含まれる分だけで、ここで無ければ取り直しても出てこない
      loadSummary(id);
    } else {
      currentDetail.summaryState = 'idle';
      renderDetail();
    }
  } catch (error) {
    if (!isCurrentDetail(id)) return;
    if (known) {
      currentDetail.content = { status: 'unavailable', paragraphs: [], truncated: false };
      renderDetail();
    } else {
      detailView.innerHTML = error.message === 'not-found'
        ? `<div class="empty-state"><strong>${escapeHtml(t('記事が見つかりません'))}</strong>${escapeHtml(t('掲載期間が終了した可能性があります。'))}</div>`
        : `<div class="empty-state"><strong>${escapeHtml(t('記事を読み込めませんでした'))}</strong>${escapeHtml(t('通信状況を確認してください。'))}</div>`;
    }
  }
}

function showList() {
  document.body.classList.remove('is-detail', 'is-onboarding');
  onboardingView.hidden = true;
  currentDetail = null;
  detailView.hidden = true;
  settingsView.hidden = true;
  settingsView.innerHTML = '';
  savedView.hidden = true;
  savedView.innerHTML = '';
  detailView.innerHTML = '';
  listView.hidden = false;
  backButton.hidden = true;
  shareButton.hidden = true;
  saveButton.hidden = true;
  document.title = 'Sivree';

  // 詳細で作成された AI 要約を一覧にも反映する
  if (state.items.length) {
    state.items = state.items.map(item => itemsById.get(item.id) ?? item);
    renderNews();
    updateStatus();
  }
  window.scrollTo(0, listScrollY);
}

backButton.addEventListener('click', () => {
  // 一覧から開いた場合はブラウザの履歴を戻り、スクロール位置も含めて元の状態に戻す
  if (openedFromList) {
    history.back();
  } else {
    location.hash = '#/';
  }
});

saveButton.addEventListener('click', () => {
  if (currentDetail?.item) toggleSave(currentDetail.item);
});

shareButton.addEventListener('click', async () => {
  const item = currentDetail?.item;
  if (!item) return;
  const title = currentDetail.summary?.headlineJa || item.title;
  const url = safeUrl(item.sourceUrl) || location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title, text: currentDetail.summary?.summary ?? title, url });
    } else {
      await navigator.clipboard.writeText(`${title}\n${url}`);
      showToast(t('リンクをコピーしました'));
    }
  } catch {
    // 共有シートを閉じた場合などは何もしない
  }
});

function leaveDetail() {
  if (openedFromList) history.back(); else location.hash = '#/';
}

/**
 * 記事の扱いを変えたあとの一覧の取り直し。詳細画面からは一覧へ戻る。
 * 一覧からのときは、見ていた位置を保つ（先頭に戻すと、読み進めた記事を見失う）
 */
async function settleList(fromDetail) {
  if (fromDetail) {
    state.items = [];
    leaveDetail();
    refreshNews();
    return;
  }
  const scrollY = window.scrollY;
  try { await refreshNews(true); } catch { /* 取り直せなくても、表示中の一覧はそのまま */ }
  window.scrollTo(0, scrollY);
}

/** 記事の「非表示」「発信元を追加」「発信元をオフ」。詳細画面と、一覧の「関心がない…」から使う。保存はこの端末のプロフィールに行う */
async function articleAction(action, item = currentDetail?.item, fromDetail = Boolean(currentDetail)) {
  if (!item) return;
  try {
    if (action === 'hide-article') {
      await updateProfile(profile => ({ ...profile, hiddenItems: [...(profile.hiddenItems ?? []).filter(id => id !== item.id), item.id].slice(-HIDDEN_LIMIT) }));
      settleList(fromDetail);
      showToast(t('非表示にしました'), {
        label: t('元に戻す'),
        run: () => updateProfile(profile => ({ ...profile, hiddenItems: (profile.hiddenItems ?? []).filter(id => id !== item.id) })).then(() => settleList(false)).catch(() => showToast(t('保存できませんでした')))
      });
    } else if (action === 'follow-source') {
      let added = true;
      await updateProfile((profile) => {
        if (profile.topics.some(topic => topic.sources?.includes(item.sourceName))) { added = false; return profile; }
        // ラベルは情報源の名前（日本語のキー）のまま保存し、表示のときに現在の言語へ訳す
        const label = item.sourceName.slice(0, 40);
        return { ...profile, topics: [...profile.topics, {
          id: `pub-${Date.now().toString(36)}`, label, enabled: true, weight: 1, keywords: [], description: '',
          alsoRequires: [], alsoRequiresRegions: [], regions: [], sourceTypes: [], sources: [item.sourceName], boostOnly: false
        }] };
      });
      showToast(added ? t('マイニュースに追加しました。設定の「関心トピック」で編集できます。') : t('すでにマイニュースに追加されています'));
    } else if (action === 'mute-source') {
      const sources = await fetch('/api/sources').then(r => r.json());
      const source = sources.find(entry => entry.feedUrl === item.feedUrl) ?? sources.find(entry => entry.sourceName === item.sourceName);
      if (!source) throw new Error('source not found');
      await updateProfile(profile => ({
        ...profile,
        // 候補は extraSources から外す（excludedSources にも入れるのは、古い画面が保存しても移行で戻さないため）
        extraSources: source.candidate ? (profile.extraSources ?? []).filter(id => id !== source.id) : profile.extraSources,
        excludedSources: [...new Set([...profile.excludedSources, source.id])]
      }));
      settleList(fromDetail);
      showToast(t('{source}をオフにしました。設定の「情報源」でオンに戻せます。', { source: t(item.sourceName) }), {
        label: t('元に戻す'),
        run: () => updateProfile(profile => ({
          ...profile,
          extraSources: source.candidate ? [...new Set([...(profile.extraSources ?? []), source.id])] : profile.extraSources,
          excludedSources: profile.excludedSources.filter(id => id !== source.id)
        })).then(() => settleList(false)).catch(() => showToast(t('保存できませんでした')))
      });
    }
  } catch {
    showToast(t('保存できませんでした'));
  }
}

// ---------- 「関心がない…」 ----------
// 記事ごとに、トピックの優先度を下げる・除外キーワードを足す・発信元をオフにする・この記事だけを隠す、の4つから選ぶ。
// 変更は端末のプロフィールに保存し、前の2つは設定の「関心トピック」にある「関心の調整」から元に戻せる（処理は interest.js）

let interestSheet = null;

const weightLabel = weight => t(WEIGHT_OPTIONS.find(option => option.value === SivreeInterest.nearestStep(weight)).label);

/** この記事に一致したトピック（一致の強い順）のうち、いまのプロフィールにあるもの */
function interestTopics(sheet) {
  const byId = new Map(sheet.profile.topics.map(topic => [topic.id, topic]));
  return [...(sheet.item.matches ?? [])].sort((a, b) => b.strength - a.strength).map(match => byId.get(match.id)).filter(Boolean);
}

let interestOpening = false;

async function openInterestSheet(item, trigger) {
  if (!window.SivreeInterest || !item || interestSheet || interestOpening) return;
  interestOpening = true;
  let profile;
  try {
    profile = await fetch('/api/profile').then(response => { if (!response.ok) throw new Error('profile-read'); return response.json(); });
  } catch {
    showToast(t('設定を読み込めませんでした'));
    return;
  } finally {
    interestOpening = false;
  }
  interestSheet = { item, profile, step: 'menu', topicId: '', error: '', draft: '', trigger, fromDetail: !detailView.hidden && currentDetail?.id === item.id };
  const root = document.createElement('div');
  root.id = 'interestSheet';
  root.className = 'sheet-backdrop';
  root.addEventListener('click', handleInterestClick);
  root.addEventListener('submit', handleInterestSubmit);
  document.body.appendChild(root);
  document.body.classList.add('has-sheet');
  renderInterestSheet();
}

function closeInterestSheet(restoreFocus = true) {
  const trigger = interestSheet?.trigger;
  interestSheet = null;
  document.getElementById('interestSheet')?.remove();
  document.body.classList.remove('has-sheet');
  if (restoreFocus && trigger?.isConnected) trigger.focus();
}

function interestOption(action, title, description, { topic = '', disabled = false } = {}) {
  return `<button class="sheet-option" type="button" data-sheet="${action}"${topic ? ` data-topic="${escapeHtml(topic)}"` : ''}${disabled ? ' disabled' : ''}>
    <strong>${escapeHtml(title)}</strong><small>${escapeHtml(description)}</small>
  </button>`;
}

function renderInterestSheet() {
  const sheet = interestSheet;
  const root = document.getElementById('interestSheet');
  if (!sheet || !root) return;
  const topics = interestTopics(sheet);
  const lowerable = topics.filter(topic => SivreeInterest.lowerStep(topic.weight) !== null);
  const lowerText = (topic) => t('優先度: {from} → {to}', { from: weightLabel(topic.weight), to: weightLabel(SivreeInterest.lowerStep(topic.weight)) });
  const lowerSummary = (topic) => t('{topic}の優先度: {from} → {to}', { topic: t(topic.label), from: weightLabel(topic.weight), to: weightLabel(SivreeInterest.lowerStep(topic.weight)) });
  const topicButtons = (action, list, describe) => list.map(topic => interestOption(action, t(topic.label), describe(topic), { topic: topic.id })).join('');
  const back = `<button class="secondary-button sheet-back" type="button" data-sheet="back">${escapeHtml(t('戻る'))}</button>`;
  let title = t('この記事に関心がない');
  let body;

  if (sheet.step === 'weight') {
    title = t('優先度を下げるトピック');
    body = `${topicButtons('lower', lowerable, lowerText)}<div class="sheet-actions">${back}</div>`;
  } else if (sheet.step === 'pick') {
    title = t('除外キーワードを足すトピック');
    body = `${topicButtons('exclude', topics, topic => t('選んだ語を含む記事は、「{topic}」には一致しなくなります。', { topic: t(topic.label) }))}<div class="sheet-actions">${back}</div>`;
  } else if (sheet.step === 'keyword') {
    const topic = topics.find(entry => entry.id === sheet.topicId);
    title = t('除外キーワードを足す');
    const words = SivreeInterest.suggestWords([sheet.item.title, sheet.item.ai?.headlineJa]);
    body = `
      <form class="sheet-form" data-sheet-form>
        <label class="field">
          <span>${escapeHtml(t('「{topic}」から除く語', { topic: t(topic?.label ?? '') }))}</span>
          <input type="text" name="keyword" value="${escapeHtml(sheet.draft ?? '')}" maxlength="${SivreeInterest.KEYWORD_MAX}" autocomplete="off" autocapitalize="off" spellcheck="false" data-sheet-focus>
        </label>
        ${words.length ? `<div class="sheet-words" role="group" aria-label="${escapeHtml(t('見出しの語'))}">${words.map(word => `<button class="sheet-word" type="button" data-sheet-word="${escapeHtml(word)}">${escapeHtml(word)}</button>`).join('')}</div>` : ''}
        <p class="sheet-hint">${escapeHtml(t('見出しの語を選ぶか、入力します。この語を含む記事は、このトピックには一致しなくなります。'))}</p>
        ${sheet.error ? `<p class="sheet-error" role="alert">${escapeHtml(sheet.error)}</p>` : ''}
        <div class="sheet-actions">${back}<button class="primary-action" type="submit">${escapeHtml(t('追加'))}</button></div>
      </form>`;
  } else {
    const reason = !topics.length ? t('この記事は、どの関心トピックにも一致していません。') : !lowerable.length ? t('一致したトピックは、すでに最低の優先度です。') : '';
    const single = topics.length === 1 ? topics[0] : null;
    body = [
      interestOption(lowerable.length === 1 ? 'lower' : 'lower-pick', t('このトピックの優先度を下げる'),
        reason || (lowerable.length === 1 ? lowerSummary(lowerable[0]) : t('一致したトピックから選びます。')),
        { topic: lowerable.length === 1 ? lowerable[0].id : '', disabled: Boolean(reason) }),
      interestOption(single ? 'exclude' : 'exclude-pick', t('除外キーワードを足す'),
        !topics.length ? reason : single ? t('選んだ語を含む記事は、「{topic}」には一致しなくなります。', { topic: t(single.label) }) : t('一致したトピックから選びます。'),
        { topic: single?.id ?? '', disabled: !topics.length }),
      interestOption('mute', t('{source}をオフにする', { source: t(sheet.item.sourceName) }), t('この発信元の記事を表示しません。設定の「情報源」で戻せます。')),
      interestOption('hide', t('今回だけ隠す'), t('この記事だけを隠します。トピックと発信元は変わりません。'))
    ].join('');
  }

  root.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="interestSheetTitle">
      <div class="sheet-head">
        <h2 id="interestSheetTitle">${escapeHtml(title)}</h2>
        <button class="icon-button" type="button" data-sheet="close" aria-label="${escapeHtml(t('閉じる'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <p class="sheet-article">${escapeHtml(displayTitle(sheet.item))}</p>
      ${body}
    </div>`;
  (root.querySelector('[data-sheet-focus]') ?? root.querySelector('.sheet-option:not(:disabled)') ?? root.querySelector('[data-sheet="close"]'))?.focus();
}

async function applyInterest(kind, args = {}) {
  const sheet = interestSheet;
  if (!sheet) return;
  const { item, fromDetail } = sheet;
  if (kind === 'hide' || kind === 'mute') {
    closeInterestSheet(false);
    await articleAction(kind === 'hide' ? 'hide-article' : 'mute-source', item, fromDetail);
    return;
  }
  let result = null;
  try {
    await updateProfile((profile) => {
      result = kind === 'lower' ? SivreeInterest.lowerWeight(profile, args.topicId, item.title) : SivreeInterest.addExclude(profile, args.topicId, args.keyword, item.title);
      return result.profile ?? profile;
    });
  } catch {
    showToast(t('保存できませんでした'));
    return;
  }
  if (result?.error) {
    const message = {
      duplicate: t('すでに追加されています'), limit: t('追加できる上限です'), empty: t('キーワードを入力してください'),
      lowest: t('一致したトピックは、すでに最低の優先度です。')
    }[result.error];
    if (sheet.step === 'keyword' && message) {
      // 入力した語は残して、直せるようにする
      sheet.error = message;
      sheet.draft = args.keyword ?? '';
      renderInterestSheet();
      return;
    }
    closeInterestSheet(false);
    showToast(message ?? t('保存できませんでした'));
    return;
  }
  const { entry } = result;
  closeInterestSheet(false);
  settleList(fromDetail);
  showToast(entry.kind === 'weight'
    ? t('「{topic}」の優先度を {from} から {to} に下げました。', { topic: t(entry.topicLabel), from: weightLabel(entry.from), to: weightLabel(entry.to) })
    : t('「{topic}」から、「{word}」を含む記事を除きました。', { topic: t(entry.topicLabel), word: entry.keyword }), {
    label: t('元に戻す'),
    run: () => undoInterest(entry.id)
  });
}

async function undoInterest(entryId) {
  try {
    await updateProfile(profile => SivreeInterest.undo(profile, entryId));
    await settleList(false);
    showToast(t('元に戻しました'));
  } catch {
    showToast(t('保存できませんでした'));
  }
}

function handleInterestClick(event) {
  const sheet = interestSheet;
  if (!sheet) return;
  if (event.target.id === 'interestSheet') { closeInterestSheet(); return; }
  const word = event.target.closest('[data-sheet-word]');
  if (word) {
    const input = event.currentTarget.querySelector('input[name="keyword"]');
    input.value = word.dataset.sheetWord;
    input.focus();
    return;
  }
  const button = event.target.closest('[data-sheet]');
  if (!button || button.disabled) return;
  const action = button.dataset.sheet;
  const goto = (step, topicId = '') => { sheet.step = step; sheet.topicId = topicId; sheet.error = ''; renderInterestSheet(); };
  if (action === 'close') closeInterestSheet();
  else if (action === 'back') goto('menu');
  else if (action === 'lower-pick') goto('weight');
  else if (action === 'exclude-pick') goto('pick');
  else if (action === 'lower') applyInterest('lower', { topicId: button.dataset.topic });
  else if (action === 'exclude') goto('keyword', button.dataset.topic);
  else if (action === 'mute' || action === 'hide') applyInterest(action);
}

function handleInterestSubmit(event) {
  event.preventDefault();
  if (!interestSheet || interestSheet.step !== 'keyword') return;
  applyInterest('exclude', { topicId: interestSheet.topicId, keyword: event.target.elements.keyword.value });
}

// Esc で閉じる。Tab は画面の中だけを回る
document.addEventListener('keydown', (event) => {
  const root = document.getElementById('interestSheet') ?? document.getElementById('aiSheet') ?? document.getElementById('installSheet');
  if (!root || !(interestSheet || aiSheet || installSheet)) return;
  if (event.key === 'Escape') { event.preventDefault(); if (aiSheet) closeAiSheet(); else if (installSheet) closeInstallSheet(); else closeInterestSheet(); return; }
  if (event.key !== 'Tab') return;
  const focusable = [...root.querySelectorAll('button:not(:disabled), input, [href]')];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
});

window.addEventListener('hashchange', () => { closeInterestSheet(false); closeAiSheet(false); closeInstallSheet(false); });

detailView.addEventListener('click', (event) => {
  if (currentDetail?.item) {
    const interest = event.target.closest('[data-action="interest-menu"]');
    if (interest) {
      openInterestSheet(currentDetail.item, interest);
      return;
    }
    if (event.target.closest('[data-action="toggle-save"]')) {
      toggleSave(currentDetail.item);
      return;
    }
    if (event.target.closest('[data-action="share-ai"]')) {
      shareToAi(SivreeSaved.toSavedItem(currentDetail.item), event.target.closest('[data-action="share-ai"]'));
      return;
    }
    if (event.target.closest('[data-action="toggle-cite"]')) {
      currentDetail.citeOpen = !currentDetail.citeOpen;
      renderDetail();
      detailView.querySelector('[data-action="toggle-cite"]')?.focus();
      return;
    }
    const formatButton = event.target.closest('[data-cite-format]');
    if (formatButton) {
      setCiteFormat(formatButton.dataset.citeFormat);
      renderDetail();
      detailView.querySelector(`[data-cite-format="${formatButton.dataset.citeFormat}"]`)?.focus();
      return;
    }
    if (event.target.closest('[data-action="copy-cite"]')) {
      const record = savedItems.find(entry => entry.id === currentDetail.item.id) ?? SivreeSaved.toSavedItem(currentDetail.item);
      if (record) copyText(SivreeSaved.formatCitations([record], citeFormat(false), citeContext()), t('引用をコピーしました'));
      return;
    }
  }
  const articleButton = event.target.closest('[data-action="hide-article"], [data-action="follow-source"], [data-action="mute-source"]');
  if (articleButton) {
    articleAction(articleButton.dataset.action);
    return;
  }
  if (event.target.closest('[data-action="retry-summary"]') && currentDetail) {
    loadSummary(currentDetail.id);
    return;
  }

  const tag = event.target.closest('.tag');
  if (!tag) return;
  searchBar.hidden = false;
  searchToggle.setAttribute('aria-expanded', 'true');
  // 入力欄には表示中の言語のタグを出し、検索には元のタグを使う
  keywordInput.value = tag.dataset.label ?? tag.dataset.tag;
  state.keyword = tag.dataset.tag;
  listScrollY = 0;
  location.hash = '#/';
  refreshNews();
});


// ---------- 保存した記事の一覧 ----------

let savedQuery = '';

/** 保存した日の新しい順。検索語があれば、見出し・発信元・メモに含むものだけ */
function visibleSaved() {
  const sorted = [...savedItems].sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  const query = savedQuery.trim().toLowerCase();
  if (!query) return sorted;
  return sorted.filter(entry => [entry.title, entry.note, entry.sourceName, t(entry.sourceName)].some(text => String(text ?? '').toLowerCase().includes(query)));
}

function renderSavedItem(entry) {
  const url = safeUrl(entry.url);
  const published = SivreeSaved.formatDate(SivreeSaved.dateParts(entry.publishedAt, entry.subgroup), locale());
  return `
    <li class="saved-item" data-id="${escapeHtml(entry.id)}">
      <div class="card-meta">
        <span class="source">${escapeHtml(t(entry.sourceName))}</span>
        ${typeBadge(entry.sourceType) ? `<span class="source-badge">${escapeHtml(typeBadge(entry.sourceType))}</span>` : ''}
        <span class="sep" aria-hidden="true"></span>
        <time datetime="${escapeHtml(entry.publishedAt)}">${escapeHtml(published)}</time>
      </div>
      <h3 class="saved-title">${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.title)}</a>` : escapeHtml(entry.title)}</h3>
      <details class="saved-note-box"${entry.note ? ' open' : ''}>
        <summary>${escapeHtml(t('メモ'))}</summary>
        <textarea rows="3" maxlength="1000" data-note-for="${escapeHtml(entry.id)}" aria-label="${escapeHtml(t('メモ'))}">${escapeHtml(entry.note)}</textarea>
      </details>
      <div class="saved-item-actions">
        <button class="text-button" type="button" data-action="copy-saved-one">${escapeHtml(t('引用をコピー'))}</button>
        <button class="text-button" type="button" data-action="share-ai">${escapeHtml(t('AIに共有'))}</button>
        <button class="text-button" type="button" data-action="unsave">${escapeHtml(t('保存を解除'))}</button>
      </div>
    </li>
  `;
}

function renderSavedList() {
  if (!savedItems.length) {
    return `<div class="empty-state"><strong>${escapeHtml(t('まだ保存した記事はありません'))}</strong>${escapeHtml(t('記事の画面の「保存」で追加できます。保存した記事は、掲載期間が過ぎても残ります。'))}</div>`;
  }
  const shown = visibleSaved();
  if (!shown.length) {
    return `<div class="empty-state"><strong>${escapeHtml(t('「{keyword}」に一致する記事はありません', { keyword: savedQuery.trim() }))}</strong>${escapeHtml(t('別のキーワードをお試しください。'))}</div>`;
  }
  return `<ul class="saved-list">${shown.map(renderSavedItem).join('')}</ul>`;
}

const savedCopyLabel = () => {
  const n = visibleSaved().length;
  return t('{n}件の引用をコピー', { n, count: n });
};

/** 「保存した記事」と「読んだ記事」を切り替えるタブ。履歴に積まず置き換えるので、戻るボタンは一覧へ戻る */
function savedTabs(active) {
  const tab = (hash, label) => `<a href="${hash}" data-replace-hash${hash === active ? ' aria-current="page"' : ''}>${escapeHtml(t(label))}</a>`;
  return `<nav class="saved-tabs">${tab('#/saved', '保存した記事')}${tab('#/history', '読んだ記事')}</nav>`;
}

function renderSaved() {
  const format = citeFormat(true);
  savedView.innerHTML = `
    <h1 class="settings-title">${escapeHtml(t('保存した記事'))}</h1>
    ${savedTabs('#/saved')}
    <p class="settings-note">${escapeHtml(t('この端末のブラウザに保存されます。Google ドライブの同期を有効にすると、端末間でも共有されます。Sivree のサーバーには送られません。'))}</p>
    ${savedItems.length ? `
      <div class="saved-toolbar">
        <label class="search-field saved-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input type="search" data-saved-search value="${escapeHtml(savedQuery)}" placeholder="${escapeHtml(t('保存した記事を検索'))}" aria-label="${escapeHtml(t('保存した記事を検索'))}" enterkeyhint="search" autocomplete="off" />
        </label>
        <div class="saved-export">
          <select class="saved-format" aria-label="${escapeHtml(t('引用の書式'))}">
            ${SAVED_FORMATS.map(name => `<option value="${name}"${name === format ? ' selected' : ''}>${escapeHtml(formatLabel(name))}</option>`).join('')}
          </select>
          <button class="secondary-button" type="button" data-action="copy-saved">${escapeHtml(savedCopyLabel())}</button>
          <button class="secondary-button" type="button" data-action="download-saved">${escapeHtml(t('ファイルに保存'))}</button>
        </div>
        <p class="settings-note">${escapeHtml(t('メモは、資料用・AI用・CSV・RIS にだけ含まれます。'))}</p>
      </div>` : ''}
    <div id="savedList">${renderSavedList()}</div>
  `;
}

async function showSaved() {
  document.body.classList.add('is-detail');
  document.body.classList.remove('is-onboarding');
  onboardingView.hidden = true;
  listView.hidden = true;
  detailView.hidden = true;
  settingsView.hidden = true;
  savedView.hidden = false;
  backButton.hidden = false;
  shareButton.hidden = true;
  saveButton.hidden = true;
  document.title = `${t('保存した記事')} | Sivree`;
  window.scrollTo(0, 0);
  savedQuery = '';
  renderSaved();
  try {
    // 別の端末から取り込んだ内容などを反映するため、開くたびに読み直す
    const profile = await fetch('/api/profile').then(r => r.json());
    if (savedView.hidden || location.hash !== '#/saved') return;
    setSaved(profile.savedItems);
    renderSaved();
  } catch {
    // 読み直せなくても、表示済みの内容を使う
  }
}

// ---------- 読んだ記事 ----------

let historyQuery = '';

function visibleHistory() {
  const query = historyQuery.trim().toLowerCase();
  if (!query) return readHistory;
  return readHistory.filter(entry => [entry.headline, entry.title, t(entry.source)].some(text => text?.toLowerCase().includes(query)));
}

function renderHistoryItem(entry) {
  const url = safeUrl(entry.url);
  // 掲載期間を過ぎた記事は Sivree では開けないが、元記事へのリンクは残る
  return `
    <li class="saved-item history-item">
      <div class="card-meta">
        <span class="source">${escapeHtml(t(entry.source))}</span>
        <span class="sep" aria-hidden="true"></span>
        <time datetime="${escapeHtml(entry.readAt)}">${escapeHtml(t('閲覧: {time}', { time: formatRelative(entry.readAt) }))}</time>
      </div>
      <h3 class="saved-title"><a href="#/article/${encodeURIComponent(entry.id)}">${escapeHtml(entry.headline || entry.title)}</a></h3>
      ${url ? `<a class="history-original" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('元記事を開く'))}${ICONS.external}</a>` : ''}
    </li>
  `;
}

function renderHistoryList() {
  if (!readHistory.length) {
    return `<div class="empty-state"><strong>${escapeHtml(t('まだ読んだ記事はありません'))}</strong>${escapeHtml(t('一覧から記事を開くと、ここに記録されます。'))}</div>`;
  }
  const shown = visibleHistory();
  if (!shown.length) {
    return `<div class="empty-state"><strong>${escapeHtml(t('「{keyword}」に一致する記事はありません', { keyword: historyQuery.trim() }))}</strong>${escapeHtml(t('別のキーワードをお試しください。'))}</div>`;
  }
  return `<ul class="saved-list">${shown.map(renderHistoryItem).join('')}</ul>`;
}

function renderHistory() {
  savedView.innerHTML = `
    <h1 class="settings-title">${escapeHtml(t('読んだ記事'))}</h1>
    ${savedTabs('#/history')}
    <p class="settings-note">${escapeHtml(t('開いた記事の新しい順に、最大{n}件まで残します。この端末のブラウザにだけ記録され、設定のコピーやドライブ同期には含まれず、Sivree のサーバーにも送られません。', { n: READ_LIMIT }))}</p>
    ${readHistory.length ? `
      <div class="saved-toolbar">
        <label class="search-field saved-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input type="search" data-history-search value="${escapeHtml(historyQuery)}" placeholder="${escapeHtml(t('読んだ記事を検索'))}" aria-label="${escapeHtml(t('読んだ記事を検索'))}" enterkeyhint="search" autocomplete="off" />
        </label>
        <div class="saved-export">
          <button class="secondary-button" type="button" data-action="clear-history">${escapeHtml(t('履歴を消去'))}</button>
        </div>
      </div>` : ''}
    <div id="historyList">${renderHistoryList()}</div>
  `;
}

function showHistory() {
  document.body.classList.add('is-detail');
  document.body.classList.remove('is-onboarding');
  onboardingView.hidden = true;
  listView.hidden = true;
  detailView.hidden = true;
  settingsView.hidden = true;
  savedView.hidden = false;
  backButton.hidden = false;
  shareButton.hidden = true;
  saveButton.hidden = true;
  document.title = `${t('読んだ記事')} | Sivree`;
  window.scrollTo(0, 0);
  historyQuery = '';
  renderHistory();
}

function refreshSavedList() {
  if (!savedItems.length) {
    renderSaved();
    return;
  }
  savedView.querySelector('#savedList').innerHTML = renderSavedList();
  const copy = savedView.querySelector('[data-action="copy-saved"]');
  if (copy) copy.textContent = savedCopyLabel();
}

savedView.addEventListener('input', (event) => {
  if (event.target.matches('[data-history-search]')) {
    historyQuery = event.target.value;
    savedView.querySelector('#historyList').innerHTML = renderHistoryList();
    return;
  }
  if (!event.target.matches('[data-saved-search]')) return;
  savedQuery = event.target.value;
  refreshSavedList();
});

savedView.addEventListener('click', (event) => {
  const tab = event.target.closest('a[data-replace-hash]');
  if (tab) {
    event.preventDefault();
    if (location.hash !== tab.getAttribute('href')) location.replace(tab.getAttribute('href'));
    return;
  }
  if (event.target.closest('[data-action="clear-history"]') && window.confirm(t('読んだ記事の履歴を消去しますか？'))) {
    readHistory = [];
    storeReadHistory();
    renderHistory();
  }
});

savedView.addEventListener('change', async (event) => {
  if (event.target.matches('.saved-format')) {
    setCiteFormat(event.target.value);
    return;
  }
  const area = event.target.closest('textarea[data-note-for]');
  if (!area) return;
  try {
    const profile = await updateProfile(current => ({
      ...current,
      savedItems: (current.savedItems ?? []).map(entry => (entry.id === area.dataset.noteFor ? { ...entry, note: area.value.slice(0, 1000) } : entry))
    }));
    setSaved(profile.savedItems);
  } catch {
    showToast(t('保存できませんでした'));
  }
});

savedView.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  // メモを書いた直後にコピーすると、メモの入力欄が外れたことによる保存（change）がまだ終わっていないことがある。
  // 書き出す内容にそのメモが入るよう、進行中の保存を待ってから読む
  if (action === 'copy-saved' || action === 'download-saved' || action === 'copy-saved-one') await profileWrites;
  const format = savedView.querySelector('.saved-format')?.value ?? citeFormat(true);
  const entry = savedItems.find(candidate => candidate.id === button.closest('.saved-item')?.dataset.id);
  if (action === 'copy-saved' || action === 'download-saved') {
    const shown = visibleSaved();
    if (!shown.length) return;
    const text = SivreeSaved.formatCitations(shown, format, citeContext());
    if (action === 'copy-saved') {
      await copyText(text, t('引用をコピーしました'));
      return;
    }
    const spec = SivreeSaved.FORMATS[format];
    const today = SivreeSaved.localParts(new Date());
    const name = `sivree-saved-${today.year}-${String(today.month).padStart(2, '0')}-${String(today.day).padStart(2, '0')}.${spec.ext}`;
    downloadText(name, text, spec.mime);
  } else if (action === 'share-ai' && entry) {
    shareToAi(entry, event.target.closest('[data-action="share-ai"]'));
  } else if (action === 'copy-saved-one' && entry) {
    await copyText(SivreeSaved.formatCitations([entry], format, citeContext()), t('引用をコピーしました'));
  } else if (action === 'unsave' && entry) {
    try {
      const profile = await updateProfile(current => ({ ...current, savedItems: (current.savedItems ?? []).filter(candidate => candidate.id !== entry.id) }));
      setSaved(profile.savedItems);
      refreshSavedList();
      showToast(t('保存を解除しました'), {
        label: t('元に戻す'),
        run: () => restoreSaved(entry).then(() => { if (!savedView.hidden && location.hash === '#/saved') refreshSavedList(); }).catch(() => showToast(t('保存できませんでした')))
      });
    } catch {
      showToast(t('保存できませんでした'));
    }
  }
});

// ---------- 地域・分野の選択（初回の質問と設定で共通） ----------

let choiceOptions = null;

async function loadChoiceOptions() {
  choiceOptions ??= await fetch('/api/options').then(r => r.json());
  return choiceOptions;
}

/**
 * 地域ごとの既定の情報源の数が分かると、地域の並び順（自動）が定まる。起動時に先に読み、地域の絞り込みを並べ直す。
 * 読み込めなければ、いまの並びのまま使う（設定や初回の質問を開くときに、もう一度読む）
 */
function refineRegionOrder() {
  if (choiceOptions) return;
  fetch('/api/options').then(r => (r.ok ? r.json() : null)).then((options) => {
    if (!Array.isArray(options?.regions)) return;
    choiceOptions ??= options;
    renderRegionOptions();
  }).catch(() => {});
}

/** 言語の選択欄。設定と初回の質問の両方で使う */
function renderLanguageSelect() {
  const options = Object.entries(LANGUAGES).map(([code, language]) =>
    `<option value="${code}" lang="${code}"${getLang() === code ? ' selected' : ''}>${escapeHtml(language.label)}</option>`).join('');
  return `<select class="language-select" name="app-lang" aria-label="${escapeHtml(t('言語を選ぶ'))}">${options}</select>`;
}

const CHECK_ICON = '<svg class="choice-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function renderChoiceGrid(kind, selected) {
  const options = kind === 'regions'
    ? regionOrder(choiceOptions.regions.map(option => option.value)).map(value => choiceOptions.regions.find(option => option.value === value))
      .map(option => ({ value: option.value, info: REGION_INFO[option.value], meta: t('情報源 {n}', { n: option.sources }) }))
    : kind === 'topics'
      ? choiceOptions.topics.map(option => ({ value: option.value, label: option.label, info: '', meta: '' }))
      : choiceOptions.categories.map(option => ({ value: option.value, info: CATEGORY_INFO[option.value], meta: t('30日で{n}件', { n: option.articles }) }));
  return `
    <div class="choice-grid" data-kind="${kind}">
      ${options.map(option => `
        <button class="choice" type="button" data-value="${escapeHtml(option.value)}" ${kind === 'categories' ? `data-cat="${escapeHtml(option.value)}"` : ''} aria-pressed="${selected.includes(option.value)}">
          <span class="choice-text">
            <span class="choice-label">${escapeHtml(t(option.label ?? option.value))}</span>
            <span class="choice-info">${escapeHtml(option.info ? t(option.info) : '')}</span>
            <span class="choice-meta">${escapeHtml(option.meta)}</span>
          </span>
          ${CHECK_ICON}
        </button>`).join('')}
    </div>
  `;
}

/** 押された選択肢を切り替え、既定の並び順で選択中の値を返す */
function toggleChoice(button, selected) {
  const grid = button.closest('.choice-grid');
  const value = button.dataset.value;
  const next = selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value];
  button.setAttribute('aria-pressed', String(next.includes(value)));
  const order = [...grid.querySelectorAll('.choice')].map(choice => choice.dataset.value);
  return order.filter(v => next.includes(v));
}

// ---------- 初回の質問 ----------

// 質問の順番と、選んだ値を入れる場所
const ONBOARDING_STEPS = ['regions', 'categories', 'topics'];
const onboarding = { step: 1, regions: [], categories: [], topics: [] };
let onboardingSyncing = false;
// ホーム画面版で、自動の貼り付けが使えないときに手で貼る欄を出す
let onboardingPasteBox = false;

function renderOnboarding() {
  const key = ONBOARDING_STEPS[onboarding.step - 1];
  const last = onboarding.step === ONBOARDING_STEPS.length;
  const selected = onboarding[key];
  const all = choiceOptions[key].map(option => option.value);
  const title = { regions: t('どの国・地域の情報を受け取りますか？'), categories: t('どの分野を柱にしますか？'), topics: t('どのテーマに関心がありますか？') }[key];
  const lead = {
    regions: t('政府・自治体、企業、研究機関、団体が自ら発表した一次情報を集めます。報道機関の記事は含みません。'),
    categories: t('選んだ分野がタブになります。マイニュースには、分野に関係なく関心トピックに一致する発表を表示します。'),
    topics: t('選んだテーマに合う発表が、マイニュースに並びます。')
  }[key];
  onboardingView.innerHTML = `
    <div class="onb-inner">
      <div class="onb-language">${renderLanguageSelect()}</div>
      ${onboarding.step === 1 && isStandalone() ? `
        <section class="onb-restore" aria-label="${escapeHtml(t('ブラウザで使っていた設定がありますか？'))}">
          <h2>${escapeHtml(t('ブラウザで使っていた設定がありますか？'))}</h2>
          <p>${escapeHtml(t('ブラウザで「設定をコピー」してから押すと、質問への回答は不要です。'))}</p>
          <button class="secondary-button" type="button" data-action="paste-profile" ${onboardingSyncing ? 'disabled' : ''}>${escapeHtml(t('貼り付けて復元'))}</button>
          ${onboardingPasteBox ? `
            <div class="paste-box">
              <textarea rows="4" spellcheck="false" aria-label="${escapeHtml(t('設定を貼り付け'))}" placeholder="${escapeHtml(t('コピーした設定をここに貼り付けます'))}"></textarea>
              <button class="secondary-button" type="button" data-action="import-profile">${escapeHtml(t('読み込む'))}</button>
            </div>` : ''}
        </section>` : ''}
      ${onboarding.step === 1 && window.SivreeSync?.available ? `
        <section class="onb-restore" aria-label="${escapeHtml(t('ほかの端末でお使いですか？'))}">
          <h2>${escapeHtml(t('ほかの端末でお使いですか？'))}</h2>
          <p>${escapeHtml(t('Google ドライブに同期した設定を読み込めば、質問への回答は不要です。'))}</p>
          ${window.SivreeSync.blockedOrigin ? `<p>${escapeHtml(t('このアドレスでは Google 同期を使えません。Tailscale の HTTPS URL を使用するか、「設定のコピー／貼り付け」で移してください。'))}</p>` : `<button class="secondary-button" type="button" data-action="restore-profile" ${onboardingSyncing ? 'disabled' : ''}>${escapeHtml(t(onboardingSyncing ? '読み込み中…' : 'Google でログインして同期'))}</button>`}
        </section>` : ''}
      <fieldset class="onb-questions" ${onboardingSyncing ? 'disabled' : ''}>
      <div class="onb-progress" aria-hidden="true">${ONBOARDING_STEPS.map((_, index) => `<span class="${index < onboarding.step ? 'is-active' : ''}"></span>`).join('')}</div>
      <p class="onb-step">${escapeHtml(t('質問 {step} / 3', { step: onboarding.step }))}</p>
      <h1 class="onb-title">${escapeHtml(title)}</h1>
      <p class="onb-lead">${escapeHtml(lead)}${escapeHtml(t('複数選べます。'))}</p>
      <button class="text-button onb-all" type="button" data-action="select-all">${escapeHtml(selected.length === all.length ? t('すべて解除') : t('すべて選択'))}</button>
      ${renderChoiceGrid(key, selected)}
      <div class="onb-actions">
        ${onboarding.step > 1 ? `<button class="secondary-button" type="button" data-action="back">${escapeHtml(t('戻る'))}</button>` : ''}
        <button class="primary-action" type="button" data-action="next" ${selected.length ? '' : 'disabled'}>${escapeHtml(last ? t('はじめる') : t('次へ'))}</button>
      </div>
      <p class="onb-note">${escapeHtml(t('あとから設定でいつでも変更できます。'))}</p>
      </fieldset>
    </div>
  `;
}

async function showOnboarding() {
  document.body.classList.add('is-onboarding');
  listView.hidden = true;
  detailView.hidden = true;
  settingsView.hidden = true;
  savedView.hidden = true;
  onboardingView.hidden = false;
  document.title = `${t('ようこそ')} | Sivree`;
  window.scrollTo(0, 0);
  onboardingView.innerHTML = `<div class="empty-state">${escapeHtml(t('読み込み中…'))}</div>`;
  try {
    await loadChoiceOptions();
    renderOnboarding();
  } catch {
    onboardingView.innerHTML = `<div class="empty-state"><strong>${escapeHtml(t('読み込めませんでした'))}</strong>${escapeHtml(t('通信状況を確認してください。'))}</div>`;
  }
}

onboardingView.addEventListener('change', (event) => {
  if (event.target.name === 'app-lang') switchLanguage(event.target.value);
});

onboardingView.addEventListener('click', async (event) => {
  const key = ONBOARDING_STEPS[onboarding.step - 1];
  const choice = event.target.closest('.choice');
  if (choice) {
    onboarding[key] = toggleChoice(choice, onboarding[key]);
    renderOnboarding();
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'paste-profile') {
    let text = '';
    try {
      // iPhone はタップの中で読む必要があるので、この前に await を置かない
      text = await navigator.clipboard.readText();
    } catch { /* 許可されなければ、下の欄に手で貼ってもらう */ }
    if (!await restoreFromText(text)) {
      onboardingPasteBox = true;
      renderOnboarding();
      onboardingView.querySelector('.paste-box textarea')?.focus();
    }
  } else if (action === 'import-profile') {
    if (!await restoreFromText(onboardingView.querySelector('.paste-box textarea').value)) showToast(t('設定の形式が正しくありません'));
  } else if (action === 'restore-profile' && !onboardingSyncing) {
    onboardingSyncing = true;
    // Start authorization inside this tap, before awaiting anything (Safari).
    const pending = runSync(() => window.SivreeSync.connect());
    renderOnboarding();
    try {
      const result = await pending;
      if (result !== undefined) {
        const profile = await fetch('/api/profile').then(response => response.json());
        if (profile.onboarded === false) showToast(t('同期済みの設定がありません。以下の質問から設定を始めてください。'));
      }
    } catch {
      showToast(t('同期できませんでした'));
    } finally {
      onboardingSyncing = false;
      renderOnboarding();
    }
  } else if (action === 'select-all') {
    const all = choiceOptions[key].map(option => option.value);
    onboarding[key] = onboarding[key].length === all.length ? [] : all;
    renderOnboarding();
  } else if (action === 'back') {
    onboarding.step = Math.max(1, onboarding.step - 1);
    renderOnboarding();
  } else if (action === 'next' && onboarding[key].length) {
    if (onboarding.step < ONBOARDING_STEPS.length) {
      onboarding.step += 1;
      renderOnboarding();
      window.scrollTo(0, 0);
      return;
    }
    event.target.disabled = true;
    try {
      const profile = await fetch('/api/profile').then(r => r.json());
      const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...profile,
          onboarded: true,
          regions: onboarding.regions,
          categories: onboarding.categories,
          // 選んだテーマだけを有効にする（それ以外のトピックは設定から有効にできる）
          topics: profile.topics.map(topic => ({ ...topic, enabled: onboarding.topics.includes(topic.id) }))
        })
      });
      if (!response.ok) throw new Error('save');
      await leaveOnboarding();
    } catch {
      event.target.disabled = false;
      showToast(t('保存できませんでした'));
    }
  }
});

/** 初回の質問を終えて（回答するか、設定を復元して）一覧に移る */
async function leaveOnboarding() {
  state.needsOnboarding = false;
  document.body.classList.remove('is-onboarding');
  onboardingView.hidden = true;
  onboardingView.innerHTML = '';
  onboardingPasteBox = false;
  state.tab = FOR_YOU_TAB;
  state.subgroupByTab = {};
  state.sourceTypeByTab = {};
  state.items = [];
  saveListState();
  await reloadFilters();
  location.hash = '#/';
  route();
  refreshNews();
}

/** 初回の画面で、コピーした設定から復元する。設定のコピーでなければ何も変えずに false を返す */
async function restoreFromText(text) {
  let profile;
  try {
    const parsed = JSON.parse(String(text).trim());
    // 別の用途でコピーした内容や、中身の無いオブジェクトは読み込まない
    if (!Array.isArray(parsed?.regions) || !parsed.regions.length || !Array.isArray(parsed.topics)) return false;
    profile = await importProfile({ ...parsed, onboarded: true });
  } catch {
    return false;
  }
  setSaved(profile.savedItems);
  showToast(t('設定を読み込みました'));
  await leaveOnboarding().catch(() => {});
  return true;
}

// ---------- マイニュースの設定 ----------

const WEIGHT_OPTIONS = [
  { value: 0.6, label: '低' },
  { value: 1, label: '中' },
  { value: 1.6, label: '高' },
  { value: 2.2, label: '最優先' }
];

let profileDraft = null;
let profileDraftBase = null;
let sourcesDraft = [];

// Apply only edits made in this settings session to the latest profile.
// Lists merge additions/removals per entry; topics merge per ID and field.
function applyDraftChanges(base, draft, current) {
  if (JSON.stringify(base) === JSON.stringify(draft)) return current;
  if (Array.isArray(base) && Array.isArray(draft)) {
    const key = value => value && typeof value === 'object' ? value.id : value;
    const b = new Map(base.map(value => [key(value), value]));
    const d = new Map(draft.map(value => [key(value), value]));
    const c = new Map((current ?? []).map(value => [key(value), value]));
    for (const id of b.keys()) if (!d.has(id)) c.delete(id);
    for (const [id, value] of d) {
      if (!b.has(id)) c.set(id, value);
      else if (JSON.stringify(b.get(id)) !== JSON.stringify(value)) c.set(id, applyDraftChanges(b.get(id), value, c.get(id)));
    }
    return [...c.values()];
  }
  if (base && draft && typeof base === 'object' && typeof draft === 'object') {
    const result = { ...current };
    for (const key of Object.keys(draft)) {
      const value = applyDraftChanges(base[key], draft[key], current?.[key]);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }
  return draft;
}
// 設定画面で表示中の区分（情報源 / 関心トピック）
let settingsPane = 'scope';
const SOURCE_TYPE_ORDER = ['official', 'corporate', 'research', 'npo'];

function nearestWeight(weight) {
  return WEIGHT_OPTIONS.reduce((best, option) => (Math.abs(option.value - weight) < Math.abs(best.value - weight) ? option : best)).value;
}

function splitKeywords(text) {
  return [...new Set(text.split(/[\n,、]/).map(word => word.trim()).filter(Boolean))];
}

// 初期設定のトピック（内容は日本語と英語の併記）。英語表示では英語の部分だけを見せる
const isUserTopic = topic => /^(pub|custom)-/.test(topic.id);
const hasJapanese = text => /[ぁ-んァ-ヶ一-龠]/.test(text);

/** 「日本語の説明。English description.」の形の説明文を、日本語の部分と英語の部分に分ける */
function splitDescription(description) {
  const match = /^([\s\S]*?。)\s*([A-Za-z][\s\S]*)$/.exec(description ?? '');
  return match ? { ja: match[1], en: match[2] } : null;
}

function renderTopicEditor(topic, index) {
  const weight = nearestWeight(topic.weight);
  // 英語表示では表示だけを英語にし、保存済みの値は編集されない限り変えない（collectSettings を参照）
  const translated = getLang() !== 'ja' && !isUserTopic(topic);
  const parts = translated ? splitDescription(topic.description) : null;
  const descriptionShown = parts ? parts.en : (topic.description ?? '');
  const hiddenKeywords = translated ? topic.keywords.filter(hasJapanese) : [];
  const keywordsShown = topic.keywords.filter(keyword => !hiddenKeywords.includes(keyword));
  const labelShown = t(topic.label);
  const conditions = [
    topic.alsoRequires?.length ? t('さらに「{words}{more}」のいずれかを含む', { words: formatList(topic.alsoRequires.slice(0, 4)), more: topic.alsoRequires.length > 4 ? '…' : '' }) : '',
    topic.regions?.length ? t('地域: {value}', { value: formatList(topic.regions.map(region => t(region))) }) : '',
    topic.sourceTypes?.length ? t('発信元: {value}', { value: formatList(topic.sourceTypes.map(typeLabel)) }) : '',
    topic.sources?.length ? t('常に対象: {value}', { value: formatList(topic.sources.map(name => t(name))) }) : '',
    topic.boostOnly ? t('単独では表示せず、他の関心と重なる記事を上位にする') : ''
  ].filter(Boolean);

  return `
    <section class="topic-editor${topic.enabled ? '' : ' is-disabled'}" data-index="${index}">
      <div class="topic-head">
        <label class="switch">
          <input type="checkbox" data-field="enabled" ${topic.enabled ? 'checked' : ''}>
          <span class="switch-track" aria-hidden="true"></span>
          <span class="visually-hidden">${escapeHtml(t('有効'))}</span>
        </label>
        <input class="topic-label" data-field="label" value="${escapeHtml(labelShown)}" data-shown="${escapeHtml(labelShown)}" maxlength="40" aria-label="${escapeHtml(t('トピック名'))}">
        <button class="icon-button topic-delete" type="button" data-action="delete-topic" aria-label="${escapeHtml(t('このトピックを削除'))}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/></svg>
        </button>
      </div>
      <div class="segmented" role="radiogroup" data-weight-shown="${weight}" aria-label="${escapeHtml(t('優先度'))}">
        ${WEIGHT_OPTIONS.map(option => `
          <label class="segment">
            <input type="radio" name="weight-${index}" data-field="weight" value="${option.value}" ${option.value === weight ? 'checked' : ''}>
            <span>${escapeHtml(t(option.label))}</span>
          </label>`).join('')}
      </div>
      <label class="field">
        <span>${escapeHtml(t('説明（内容の近さで探します。キーワードを含まない記事も対象になります。空欄ならキーワードだけで判定）'))}</span>
        <textarea data-field="description" rows="3" maxlength="600" ${parts ? `data-ja="${escapeHtml(parts.ja)}" data-shown="${escapeHtml(descriptionShown)}"` : ''} placeholder="${escapeHtml(t('読みたい記事の内容を文章で（例: 人型ロボットやロボット学習の研究と事業化）。地名は文章よりキーワード向きです'))}">${escapeHtml(descriptionShown)}</textarea>
      </label>
      <label class="field">
        <span>${escapeHtml(t('キーワード（改行またはカンマ区切り。日本語・英語のどちらでも）'))}</span>
        <textarea data-field="keywords" rows="3" data-shown="${escapeHtml(keywordsShown.join(', '))}" data-hidden="${escapeHtml(JSON.stringify(hiddenKeywords))}">${escapeHtml(keywordsShown.join(', '))}</textarea>
        ${hiddenKeywords.length ? `<small class="field-note">${escapeHtml(t('日本語のキーワード{n}件は英語表示では隠れていますが、そのまま使われます。編集するには日本語表示に切り替えてください。', { n: hiddenKeywords.length }))}</small>` : ''}
      </label>
      ${topic.excludeKeywords?.length ? `
      <label class="field">
        <span>${escapeHtml(t('除外キーワード（これを含む記事は、このトピックには一致しません。改行またはカンマ区切り）'))}</span>
        <textarea data-field="excludeKeywords" rows="2" data-shown="${escapeHtml(topic.excludeKeywords.join(', '))}">${escapeHtml(topic.excludeKeywords.join(', '))}</textarea>
      </label>` : ''}
      ${conditions.length ? `<p class="topic-conditions">${conditions.map(escapeHtml).join('<br>')}</p>` : ''}
    </section>
  `;
}

// 内容の近さによる判定（手元の埋め込みモデル）が使えるかどうか
function semanticStatusNote() {
  const semantic = state.config?.semantic;
  if (!semantic) return '';
  if (!semantic.enabled) return `<p class="settings-note">${escapeHtml(t('内容の近さによる判定は無効です（キーワードだけで判定しています）。'))}</p>`;
  return semantic.available
    ? `<p class="settings-note">${escapeHtml(t('{chip} のように「≈」が付いた関心は、キーワードではなく内容の近さで一致した記事です。判定はこのサーバー上の埋め込みモデル（{model}）で行い、外部の AI サービスは使いません。', { chip: '\u0000', model: semantic.model })).replace('\u0000', `<span class="match-chip is-semantic">${escapeHtml(t('生成AI'))}</span>`)}</p>`
    : `<p class="settings-note is-warning">${escapeHtml(t('埋め込みモデル（{model}）に接続できないため、いまはキーワードだけで判定しています。', { model: semantic.model }))}</p>`;
}

// ---------- 情報源の選択 ----------

function isOutOfRegion(source) {
  return profileDraft.regions.length > 0 && !profileDraft.regions.includes(source.subgroup);
}

/** 選んだ地域の情報源を先に、対象外の地域の情報源は後ろにまとめる。その中は、地域の並び順（regionOrder）に従う */
function compareByRegion() {
  const rank = regionRanker();
  return (a, b) => Number(isOutOfRegion(a)) - Number(isOutOfRegion(b)) || rank(a.subgroup) - rank(b.subgroup);
}

function uniqueSources(sources) {
  const result = new Map();
  for (const source of sources) {
    const previous = result.get(source.id);
    result.set(source.id, previous ? { ...previous, categories: [...new Set([...previous.categories, ...source.categories])] } : source);
  }
  return [...result.values()];
}

function isSourceEnabled(source) {
  if (isOutOfRegion(source)) return false;
  // 候補（既定ではオフの情報源）は、オンにしたもの（extraSources）だけが有効
  return source.candidate ? profileDraft.extraSources.includes(source.id) : !profileDraft.excludedSources.includes(source.id);
}

// 同じ名前で別フィードの情報源（例: オンタリオ州証券委員会の2つのフィード、PR Newswire の各リスト）の名前。行名で見分けられないので、フィードのラベルを行名にする
let ambiguousNames = { for: null, names: new Set() };
function isAmbiguousName(source) {
  if (ambiguousNames.for !== sourcesDraft) {
    const counts = new Map();
    // 専門パックの情報源は、いつもラベルで表示するので、数えない
    for (const candidate of uniqueSources(sourcesDraft).filter(value => !value.pack)) counts.set(candidate.sourceName, (counts.get(candidate.sourceName) ?? 0) + 1);
    ambiguousNames = { for: sourcesDraft, names: new Set([...counts].filter(([, n]) => n > 1).map(([name]) => name)) };
  }
  return ambiguousNames.names.has(source.sourceName);
}

function renderSourceRow(source, context = '') {
  const professional = typeof context === 'string' && context.startsWith('professional-');
  const inputId = `source-${source.id}${professional ? `-${context}` : ''}`;
  const enabled = isSourceEnabled(source);
  const outOfRegion = isOutOfRegion(source);
  // 専門パックの中、または同じ名前の情報源が複数ある行は、ラベルを行名にし、発信元名は説明行に回す（ラベルに含まれていれば繰り返さない）
  const labelAsName = professional || isAmbiguousName(source);
  const otherName = labelAsName ? source.sourceName : source.label;
  const repeated = labelAsName && !professional && t(source.label).includes(t(source.sourceName));
  const details = [t(source.label) !== t(source.sourceName) && !repeated ? t(otherName) : '', t(source.subgroup), formatList(source.categories.map(category => t(category))), outOfRegion ? t('選んだ地域の対象外') : t('30日で{n}件', { n: source.count }), !outOfRegion && source.count === 0 ? formatLatestAnnouncement(source.health?.newestEntry) : ''].filter(Boolean);
  // 直近の取得に失敗した情報源（発信元のサイトの変更や、アクセスの制限など）
  const failing = !outOfRegion && source.health && !source.health.ok;
  const url = safeUrl(source.sourceUrl);
  return `
    <li class="source-row${enabled ? '' : ' is-off'}">
      <label class="switch">
        <input id="${escapeHtml(inputId)}" type="checkbox" aria-label="${escapeHtml(t('{name}を使う', { name: t(source.label) }))}" data-source="${escapeHtml(source.id)}" ${enabled ? 'checked' : ''} ${outOfRegion ? 'disabled' : ''}>
        <span class="switch-track" aria-hidden="true"></span>
        <span class="visually-hidden">${escapeHtml(t('{name}を使う', { name: t(source.label) }))}</span>
      </label>
      <label class="source-meta" for="${escapeHtml(inputId)}">
        <span class="source-name">${escapeHtml(t(labelAsName ? source.label : source.sourceName))}</span>
        ${professional && !source.pack ? `<span class="source-free-label">${escapeHtml(t('無料の情報源'))}</span>` : ''}
        <span class="source-desc">${details.map(escapeHtml).join(' · ')}</span>
        ${failing ? `<span class="source-error">${escapeHtml(t('取得できていません（発信元のサイトの変更またはアクセス制限）'))}</span>` : ''}
      </label>
      ${url ? `<a class="source-link icon-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t('{name}のサイトを開く', { name: t(source.sourceName) }))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>
      </a>` : ''}
    </li>
  `;
}

// Display placement is independent of default-on state. A newly registered
// ministry belongs beside other ministries, while its opt-in remains intact.
function inPrimarySourceCatalog(source) {
  return !source.candidate || (!source.pack && source.sourceType === 'official' && ['national', 'international'].includes(source.level));
}

function renderSourceGroup(type) {
  const sources = uniqueSources(sourcesDraft)
    .filter(source => source.sourceType === type && inPrimarySourceCatalog(source))
    // 選んだ地域の情報源を先に、対象外の地域の情報源は後ろにまとめる
    .sort(compareByRegion());
  if (!sources.length) return '';
  const enabledCount = sources.filter(isSourceEnabled).length;
  const available = sources.filter(source => !isOutOfRegion(source)).length;
  return `
    <section class="source-group" data-type="${type}">
      <div class="source-group-head">
        <h2>${escapeHtml(typeLabel(type))} <span class="source-count">${enabledCount}/${available}</span></h2>
        ${available ? `<button class="text-button" type="button" data-action="toggle-group" data-type="${type}">${escapeHtml(enabledCount ? t('すべてオフ') : t('すべてオン'))}</button>` : ''}
      </div>
      ${type === 'official' ? [...new Set(sources.map(source => source.subgroup))].map(region => `<div class="source-country"><h3 class="source-country-heading">${escapeHtml(t(region))}</h3><ul class="source-list">${sources.filter(source => source.subgroup === region).map(renderSourceRow).join('')}</ul></div>`).join('') : `<ul class="source-list">${sources.map(renderSourceRow).join('')}</ul>`}
    </section>
  `;
}

/** 候補（既定ではオフ）の一覧。オンにしたものは、上の情報源の一覧には出さず、ここでオフに戻す */
const CANDIDATE_KIND_LABELS = {
  national: '国の機関', regional: '州・都道府県の機関', local: '自治体',
  international: '国際機関', official: '政府・自治体',
  research: '研究機関', corporate: '企業', npo: '団体・NPO'
};
// 標準の順: 国の機関 → 国際機関 → 州・県 → 自治体 → その他（利用者の所在地を前提にしない）
const CANDIDATE_KIND_ORDER = ['national', 'international', 'regional', 'local', 'official', 'research', 'corporate', 'npo'];
const SOURCE_AREA_LABELS = {
  'CA-MB': 'マニトバ州', 'CA-NL': 'ニューファンドランド・ラブラドール州', 'CA-ON': 'オンタリオ州', 'CA-SK': 'サスカチュワン州',
  'US-CA': 'カリフォルニア州', 'US-NY': 'ニューヨーク州', 'US-TX': 'テキサス州'
};
// 州・県の並びは、画面の言語での名前の順（登録した順や、開発者の所在地を先にしない）
const areaName = area => SOURCE_AREA_LABELS[area] ? t(SOURCE_AREA_LABELS[area]) : '';
const candidateKind = source => source.sourceType === 'official' ? (source.level || 'official') : source.sourceType;
function candidateCount(sources) {
  return `${sources.filter(isSourceEnabled).length}/${sources.filter(source => !isOutOfRegion(source)).length}`;
}

function renderCandidateRegions(sources) {
  const regions = [...new Set(sources.map(source => source.subgroup))];
  return regions.map(region => {
    const regional = sources.filter(source => source.subgroup === region);
    return `<details class="candidate-region" data-candidate-region="${escapeHtml(region)}" ${regional.some(isSourceEnabled) ? 'open' : ''}>
      <summary>${escapeHtml(t(region))} <span class="source-count">${candidateCount(regional)}</span></summary>
      <div class="candidate-region-body">${CANDIDATE_KIND_ORDER.map(kind => {
        const typed = regional.filter(source => candidateKind(source) === kind);
        const areas = [...new Set(typed.map(source => ['local', 'regional'].includes(kind) ? (source.area || '') : ''))].sort((a, b) => areaName(a).localeCompare(areaName(b), locale()));
        return areas.map(area => {
          const group = typed.filter(source => (['local', 'regional'].includes(kind) ? (source.area || '') : '') === area);
          const areaLabel = areaName(area);
          return `<section class="candidate-kind" data-candidate-kind="${escapeHtml(kind)}">
            <h4>${escapeHtml(t(CANDIDATE_KIND_LABELS[kind]))}${areaLabel ? ` · ${escapeHtml(areaLabel)}` : ''} <span class="source-count">${candidateCount(group)}</span></h4>
            <ul class="source-list">${group.map(renderSourceRow).join('')}</ul>
          </section>`;
        }).join('');
      }).join('')}</div>
    </details>`;
  }).join('');
}

function professionalGroups(packId) {
  const sources = uniqueSources(sourcesDraft);
  const workflows = [...new Map(sources.flatMap(source => source.workflows ?? []).filter(workflow => workflow.pack === packId).map(workflow => [workflow.id, workflow])).values()];
  const groups = workflows.map(workflow => ({ ...workflow, sources: sources.filter(source => source.workflows?.some(value => value.id === workflow.id)) }));
  const other = sources.filter(source => source.pack?.id === packId && !source.workflows?.some(workflow => workflow.pack === packId));
  if (other.length) groups.push({ id: `${packId}-other`, name: 'その他の情報源', pack: packId, sources: other });
  return groups;
}

function selectionCount(sources) {
  const eligible = sources.filter(source => !isOutOfRegion(source));
  return t('選択済み {selected}/{total}件', { selected: eligible.filter(isSourceEnabled).length, total: eligible.length });
}

function renderProfessionalGroup(group) {
  const eligible = group.sources.filter(source => !isOutOfRegion(source));
  const selected = eligible.filter(isSourceEnabled).length;
  return `<details class="professional-group" data-workflow-choice="${escapeHtml(group.id)}">
    <summary><span class="professional-group-name">${escapeHtml(t(group.name))}</span><span class="source-count" data-workflow-count>${escapeHtml(selectionCount(group.sources))}</span></summary>
    ${eligible.length ? `<div class="professional-group-actions" role="group" aria-label="${escapeHtml(t(group.name))}">
      <button type="button" class="text-button" data-action="set-workflow" data-workflow="${escapeHtml(group.id)}" data-enabled="true" ${selected === eligible.length ? 'disabled' : ''}>${escapeHtml(t('すべてオン'))}</button>
      <button type="button" class="text-button" data-action="set-workflow" data-workflow="${escapeHtml(group.id)}" data-enabled="false" ${selected ? '' : 'disabled'}>${escapeHtml(t('すべてオフ'))}</button>
    </div><ul class="source-list">${eligible.map(source => renderSourceRow(source, `professional-${group.id}`)).join('')}</ul>` : `<div class="professional-group-empty"><p class="settings-note">${escapeHtml(t('選択中の地域には対象の情報源がありません。'))}</p><button type="button" class="text-button" data-action="edit-scope">${escapeHtml(t('地域・分野を変更'))}</button></div>`}
  </details>`;
}

function renderProfessionalPacks() {
  const packs = [...new Map(sourcesDraft.filter(source => source.pack).map(source => [source.pack.id, source.pack])).values()];
  if (!packs.length) return '';
  return `<section class="specialist-packs" aria-labelledby="professional-title">
    <h2 id="professional-title">${escapeHtml(t('専門パック'))}</h2>
    <p class="settings-note professional-intro">${escapeHtml(t('分野を開いて情報源を選択します。関連する無料の情報源も一緒に選べます。'))}</p>
    ${packs.map(pack => {
      const groups = professionalGroups(pack.id);
      const sources = [...new Map(groups.flatMap(group => group.sources).map(source => [source.id, source])).values()];
      return `<section class="source-pack" data-pack="${escapeHtml(pack.id)}" aria-labelledby="pack-${escapeHtml(pack.id)}">
        <header class="source-pack-head"><h3 id="pack-${escapeHtml(pack.id)}">${escapeHtml(t(pack.name))}</h3><span class="source-badge">${escapeHtml(t('正式版では有償（ベータ中は無料）'))}</span>
        <p class="source-pack-description">${escapeHtml(t(pack.blurb))}</p><span class="source-count" data-pack-count>${escapeHtml(selectionCount(sources))}</span></header>
        <div class="professional-groups">${groups.map(renderProfessionalGroup).join('')}</div>
      </section>`;
    }).join('')}
  </section>`;
}

function renderCandidateGroup() {
  const sources = sourcesDraft
    .filter(source => !inPrimarySourceCatalog(source) && !source.pack)
    .sort(compareByRegion());
  if (!sources.length) return '';
  const enabledCount = sources.filter(isSourceEnabled).length;
  const available = sources.filter(source => !isOutOfRegion(source)).length;
  return `
    <section class="source-group source-candidates" data-candidates>
      <div class="source-group-head">
        <h2>${escapeHtml(t('追加情報源'))} <span class="source-count">${enabledCount}/${available}</span></h2>
      </div>
      <p class="settings-note">${escapeHtml(t('既定ではオフの情報源です。オンにしたものだけ、ニュースに表示します。'))}</p>
      <p class="settings-note">${escapeHtml(t('自治体の情報源は登録済みの地域のみです。所在地から自動選定するものではありません。'))}</p>
      <div class="additional-source-countries">${renderCandidateRegions(sources)}</div>
    </section>
  `;
}

function sourceSummary() {
  // The denominator is every selectable source, including additions still off.
  const selectable = uniqueSources(sourcesDraft).filter(source => !isOutOfRegion(source));
  const available = selectable.length;
  const enabled = selectable.filter(isSourceEnabled).length;
  return t('選んだ地域の{available}件中 <strong>{enabled}件</strong>を使用中', { available, enabled, n: enabled });
}

function renderSourcesPane() {
  return `
    <p class="settings-lead">${escapeHtml(t('政府・自治体、企業、研究機関、団体・NPO が自ら公開した発表だけを集めています。報道機関の記事や論評は含みません。オフにした情報源は、すべてのタブとブリーフィングに表示されず、取り込みもしません。'))}</p>
    <p class="source-summary">${sourceSummary()}</p>
    <p class="settings-note">${escapeHtml(t('選択中の地域: {regions}', { regions: formatList(regionOrder(profileDraft.regions).map(region => t(region))) }))} <button type="button" class="text-button" data-action="edit-scope">${escapeHtml(t('地域・分野を変更'))}</button></p>
    <p class="settings-note">${escapeHtml(t('情報源名またはスイッチで切り替え、最後に「保存」を押してください。'))}</p>
    <label class="candidate-search"><span class="visually-hidden">${escapeHtml(t('情報源を検索'))}</span><input type="search" data-candidate-search placeholder="${escapeHtml(t('情報源を検索'))}" /></label>
    <p class="settings-note" data-candidate-empty hidden>${escapeHtml(t('該当する情報源がありません'))}</p>
    ${SOURCE_TYPE_ORDER.map(renderSourceGroup).join('')}
    ${renderCandidateGroup()}
    ${renderProfessionalPacks()}
  `;
}

const ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>';
const ARROW_DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg>';

/** 地域の並び順の並べ替え（上へ・下へのボタン。ドラッグには頼らない）。並びは保存するまで下書き */
function renderRegionOrderEditor() {
  const order = regionOrder();
  const custom = (profileDraft.regionOrder ?? []).length > 0;
  const move = (region, direction, disabled) => `<button type="button" class="icon-button" data-action="move-region" data-region="${escapeHtml(region)}" data-direction="${direction}" ${disabled ? 'disabled' : ''} aria-label="${escapeHtml(t(direction === 'up' ? '{name}を上へ' : '{name}を下へ', { name: t(region) }))}">${direction === 'up' ? ARROW_UP : ARROW_DOWN}</button>`;
  return `
    <h2 class="settings-subtitle">${escapeHtml(t('地域の並び順'))}</h2>
    <p class="settings-note">${escapeHtml(t('地域の選択肢と情報源の一覧は、この順に並びます。並び順を変えても、表示される記事や情報源は変わりません。'))}</p>
    <ol class="region-order">
      ${order.map((region, index) => `<li class="region-order-row"><span class="region-order-name">${escapeHtml(t(region))}</span>${move(region, 'up', index === 0)}${move(region, 'down', index === order.length - 1)}</li>`).join('')}
    </ol>
    <p class="settings-note">${escapeHtml(custom ? t('並べ替えた順で表示しています。') : t('いまは自動の並び順です（端末の言語と情報源の数から決めます）。'))}</p>
    <button type="button" class="text-button" data-action="reset-region-order" ${custom ? '' : 'disabled'}>${escapeHtml(t('自動に戻す'))}</button>
  `;
}

function renderScopePane() {
  return `
    <p class="settings-lead">${escapeHtml(t('受け取る国・地域と、柱にする分野を選びます。選んだ分野がタブになります。選んだ地域の外の情報源は取り込みません。マイニュースとブリーフィングは関心トピックで選ぶため、分野に関係なく一致する発表を表示します。'))}</p>
    <h2 class="settings-subtitle">${escapeHtml(t('国・地域'))}</h2>
    ${renderChoiceGrid('regions', profileDraft.regions)}
    <section class="region-order-section" data-region-order-section>${renderRegionOrderEditor()}</section>
    <h2 class="settings-subtitle">${escapeHtml(t('分野'))}</h2>
    ${renderChoiceGrid('categories', profileDraft.categories)}
  `;
}

/**
 * 記事の「関心がない…」で行った調整の一覧。いま効いているかは、記録ではなくトピックの現在の値で判断する。
 * 「元に戻す」は下書きに反映し、「保存」で確定する（ほかの設定と同じ）
 */
function renderAdjustments() {
  const list = profileDraft.adjustments ?? [];
  if (!list.length || !window.SivreeInterest) return '';
  const rows = list.map((entry) => {
    const status = SivreeInterest.stateOf(profileDraft, entry);
    const topic = profileDraft.topics.find(candidate => candidate.id === entry.topicId);
    const what = entry.kind === 'weight'
      ? t('優先度 {from} → {to}', { from: weightLabel(entry.from), to: weightLabel(entry.to) })
      : t('除外キーワード「{word}」', { word: entry.keyword });
    const note = [
      new Date(entry.at).toLocaleDateString(locale()),
      entry.title ? t('きっかけ: {title}', { title: entry.title }) : '',
      status === 'missing' ? t('トピックは削除されています') : status === 'changed' ? t('設定で変更済み') : ''
    ].filter(Boolean).join(' · ');
    return `
      <li class="adjustment${status === 'active' ? '' : ' is-inactive'}" data-adjustment="${escapeHtml(entry.id)}">
        <div class="adjustment-text">
          <strong>${escapeHtml(t(topic?.label ?? entry.topicLabel))}</strong> ${escapeHtml(what)}
          <small>${escapeHtml(note)}</small>
        </div>
        <button class="text-button" type="button" data-action="undo-adjustment" data-id="${escapeHtml(entry.id)}">${escapeHtml(status === 'active' ? t('元に戻す') : t('記録を消す'))}</button>
      </li>`;
  }).join('');
  return `
    <section class="adjustments" aria-labelledby="adjustmentsTitle">
      <h2 class="settings-subtitle" id="adjustmentsTitle">${escapeHtml(t('関心の調整'))}</h2>
      <p class="settings-note">${escapeHtml(t('記事の「関心がない…」で行った調整です。「元に戻す」を押して保存すると、調整の前の状態に戻ります。'))}</p>
      <ul class="adjustment-list">${rows}</ul>
    </section>`;
}

function renderTopicsPane() {
  return `
    <p class="settings-lead">${escapeHtml(t('関心のあるトピックを登録すると、キーワードを含む記事と、説明に内容が近い記事を、関連度と新しさで並べて「マイニュース」に表示します。優先度が高いトピックほど上位に表示されます。'))}</p>
    ${semanticStatusNote()}
    ${renderAdjustments()}
    <div id="topicList">${profileDraft.topics.map(renderTopicEditor).join('')}</div>
    <button class="add-topic" type="button" data-action="add-topic">${escapeHtml(t('＋ トピックを追加'))}</button>
  `;
}

function renderSettings() {
  settingsView.innerHTML = `
    <h1 class="settings-title">${escapeHtml(t('設定'))}</h1>
    <section class="settings-language">
      <h2 class="settings-subtitle">${escapeHtml(getLang() === 'en' ? t('言語') : `${t('言語')} / Language`)}</h2>
      ${renderLanguageSelect()}
      <p class="settings-note">${escapeHtml(t('画面の表示言語です。記事の本文や要約は発信元・要約エンジンの言語のまま表示されます。'))}</p>
      <h2 class="settings-subtitle">${escapeHtml(t('画像'))}</h2>
      <label class="images-toggle">
        <input type="checkbox" data-action="toggle-images" ${imagesOn() ? 'checked' : ''}>
        <span>${escapeHtml(t('記事の画像を表示する'))}</span>
      </label>
      <p class="settings-note">${escapeHtml(t('オンにすると、画像は発信元のサーバーから直接読み込まれ、閲覧していることが発信元に伝わります（IP アドレスなど）。'))}</p>
    </section>
    <div class="segmented settings-tabs" role="radiogroup" aria-label="${escapeHtml(t('設定の区分'))}">
      ${[['scope', '地域・分野'], ['sources', '情報源'], ['topics', '関心トピック']].map(([value, label]) => `
        <label class="segment">
          <input type="radio" name="settings-pane" value="${value}" ${settingsPane === value ? 'checked' : ''}>
          <span>${escapeHtml(t(label))}</span>
        </label>`).join('')}
    </div>
    <div class="settings-pane">${{ scope: renderScopePane, sources: renderSourcesPane, topics: renderTopicsPane }[settingsPane]()}</div>
    <div class="settings-actions">
      <button class="secondary-button" type="button" data-action="reset-profile">${escapeHtml(t('初期設定に戻す'))}</button>
      <button class="primary-action" type="button" data-action="save-profile">${escapeHtml(t('保存'))}</button>
    </div>
    ${renderSettingsExtras()}
  `;
}

function renderSettingsExtras() {
  const hidden = profileDraft.hiddenItems?.length ?? 0;
  // 質問の入った書式（.github/ISSUE_TEMPLATE）で開く
  const feedback = template => `${FEEDBACK_URL}?template=${template}`;
  return `
    <section class="settings-extra">
      ${isStandalone() ? '' : `
        <div class="install-section" ${canOfferInstall() ? '' : 'hidden'}>
          <h2 class="settings-subtitle">${escapeHtml(t('ホーム画面に追加'))}</h2>
          <p class="settings-note">${escapeHtml(t('ブラウザを開かずに、アイコンから起動できます。'))}</p>
          <div class="extra-actions"><button class="secondary-button" type="button" data-action="install-app">${escapeHtml(t('ホーム画面に追加'))}</button></div>
        </div>`}
      <h2 class="settings-subtitle">${escapeHtml(t('設定の持ち運び'))}</h2>
      <p class="settings-note">${escapeHtml(t('保存済みの設定（地域・分野、情報源、関心トピック、非表示にした記事、保存した記事）をコピーして、別の端末に貼り付けられます。アカウントやサーバーへの保存はありません。'))}</p>
      <div class="extra-actions">
        <button class="secondary-button" type="button" data-action="copy-settings">${escapeHtml(t('設定をコピー'))}</button>
        <button class="secondary-button" type="button" data-action="paste-settings">${escapeHtml(t('設定を貼り付け'))}</button>
      </div>
      <div class="paste-box" hidden>
        <textarea rows="5" spellcheck="false" aria-label="${escapeHtml(t('設定を貼り付け'))}" placeholder="${escapeHtml(t('コピーした設定をここに貼り付けます'))}"></textarea>
        <button class="secondary-button" type="button" data-action="import-settings">${escapeHtml(t('読み込む'))}</button>
      </div>
      ${hidden ? `<p class="settings-note hidden-note">${escapeHtml(t('非表示にした記事 {n}件', { n: hidden, count: hidden }))}
        <button class="text-button" type="button" data-action="restore-hidden">${escapeHtml(t('すべて元に戻す'))}</button></p>` : ''}
      ${renderSyncSection()}
      <h2 class="settings-subtitle">${escapeHtml(t('ご意見・情報源のリクエスト'))}</h2>
      <p class="settings-note">${escapeHtml(t('GitHub の公開ページ（Issues）に投稿されます。GitHub のアカウントが必要です。'))}</p>
      <div class="extra-actions">
        <a class="secondary-button" href="${escapeHtml(feedback('feedback.yml'))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('ご意見を送る'))}</a>
        <a class="secondary-button" href="${escapeHtml(feedback('source-request.yml'))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('情報源をリクエスト'))}</a>
      </div>
      <p class="settings-note"><a href="about.html" target="_blank" rel="noopener">${escapeHtml(t('Sivree について'))}</a> · <a href="legal.html" target="_blank" rel="noopener">${escapeHtml(t('プライバシー・利用条件'))}</a></p>
      <p class="settings-note">© 2026 Knowgic Technology</p>
    </section>
  `;
}

/** Google ドライブでの同期の項目。クライアント ID が未設定（SivreeSync.available が偽）なら出さない */
function renderSyncSection() {
  if (!window.SivreeSync?.available) return '';
  if (window.SivreeSync.blockedOrigin) return `<h2 class="settings-subtitle">${escapeHtml(t('Google ドライブで同期'))}</h2><p class="settings-note">${escapeHtml(t('このアドレスでは Google 同期を使えません。Tailscale の HTTPS URL を使用するか、「設定のコピー／貼り付け」で移してください。'))}</p>`;
  const state = window.SivreeSync.state();
  const button = (action, label) => `<button class="secondary-button" type="button" data-action="${action}">${escapeHtml(t(label))}</button>`;
  const time = (value) => new Date(value).toLocaleString(locale());
  // ドライブ側の更新時刻は、2 台で同じ時刻なら同じファイル（同じ Google アカウント）を見ていると確かめられる
  const status = state.enabled && state.lastAt
    ? `<p class="settings-note">${escapeHtml(t('同期は有効です。最終同期: {time}', { time: time(state.lastAt) }))}${
      state.remoteSavedAt ? `<br>${escapeHtml(t('ドライブ上の設定の更新: {time}', { time: time(state.remoteSavedAt) }))}` : ''}</p>${
      window.SivreeSync.needsAuth() ? `<p class="settings-note">${escapeHtml(t('同期を再開するには「今すぐ同期」を押してください（Google の許可は約 1 時間で切れます）。'))}</p>` : ''}`
    : '';
  const howTo = state.enabled
    ? t('設定を保存するとドライブにも反映します。ほかの端末で変えた設定は「今すぐ同期」で読み込みます。')
    : t('ほかの端末でも、同じ Google アカウントでこのボタンを押してください。');
  return `
      <h2 class="settings-subtitle">${escapeHtml(t('Google ドライブで同期'))}</h2>
      <p class="settings-note">${escapeHtml(t('設定を、あなたの Google ドライブ内のこのアプリ専用の非表示フォルダに保存して、端末間で同期します。Sivree のサーバーには保存されません。Google へのログインは同期のためだけに使い、このフォルダ以外のファイルは読めません。'))}</p>
      <p class="settings-note">${escapeHtml(howTo)}</p>
      ${status}
      <p id="syncProblem" class="settings-note"${!state.error && !window.SivreeSync.needsSync?.() ? ' hidden' : ''}>${escapeHtml(t(state.error ? '同期できませんでした' : 'この端末に未同期の変更があります。'))}</p>
      <div class="extra-actions">
        ${state.enabled
          ? button('sync-now', '今すぐ同期') + button('sync-disconnect', '同期をやめる') + button('sync-delete', 'ドライブの保存データを削除')
          : button('sync-connect', 'Google でログインして同期')}
      </div>`;
}

/** 同期を始める。押した操作から、間に await を挟まずに呼ぶこと（iPhone では、挟むと Google のログイン画面が開かない） */
async function runSync(operation) {
  if (settingsView && !settingsView.hidden) collectSettings();
  try {
    const action = await operation();
    if (action !== 'pull') showToast(t('同期しました'));
    if (settingsView && !settingsView.hidden) renderSettings();
    return action;
  } catch (error) {
    const reason = error?.message;
    if (reason === 'oauth-origin') { showToast(t('このアドレスでは Google 同期を使えません。Tailscale の HTTPS URL を使用するか、「設定のコピー／貼り付け」で移してください。')); return; }
    // 利用者が閉じた・もう一度押した場合は、知らせることがない
    if (reason === 'popup_closed' || reason === 'superseded') return;
    if (reason === 'popup' || reason === 'auth') showToast(t('もう一度押すと、Google のログイン画面を開きます。'));
    else if (reason === 'scope') showToast(t('同期するには、Google の画面で Google ドライブへのアクセスを許可してください。'));
    else showToast(t('同期できませんでした'));
  }
}

/** 許可切れ、未送信の変更、同期失敗があるときは再試行ボタンを残す */
function updateSyncButton() {
  const sync = window.SivreeSync;
  syncButton.hidden = !(sync?.needsAuth() || sync?.needsSync?.());
  syncButton.title = sync?.state().error ? t('同期できませんでした') : t('今すぐ同期');
  const problem = document.getElementById('syncProblem');
  if (problem) {
    problem.hidden = !sync?.state().error && !sync?.needsSync?.();
    problem.textContent = t(sync?.state().error ? '同期できませんでした' : 'この端末に未同期の変更があります。');
  }
}

/** タップの処理の中で呼ぶ（Google の許可はタップの中でしか取れない） */
const syncFromTap = () => runSync(() => window.SivreeSync.syncNow());
syncButton.addEventListener('click', syncFromTap);

if (window.SivreeSync) {
  window.SivreeSync.on((event) => {
    updateSyncButton();
    if (event.type === 'error') showToast(t('同期できませんでした'));
    if (event.type !== 'pulled') return;
    // ドライブ側の設定を取り込んだら、画面を読み込み直して反映する。
    // 設定画面では、手動同期でも編集中の内容を消さず、保存時に最新データへ変更だけを重ねる
    if (!settingsView.hidden) {
      showToast(t('ドライブの設定を読み込みました'), { label: t('再読み込み'), run: () => location.reload() });
      return;
    }
    showToast(t('ドライブの設定を読み込みました'));
    setTimeout(() => location.reload(), 900);
  });
  window.SivreeSync.auto();
}

// 入力欄の内容を下書きに反映する（再描画の前に呼ぶ）
function collectSettings() {
  // 情報源のオン・オフは切り替えた時点で下書きに反映済み
  settingsView.querySelectorAll('.topic-editor').forEach((editor) => {
    const topic = profileDraft.topics[Number(editor.dataset.index)];
    topic.enabled = editor.querySelector('[data-field="enabled"]').checked;
    // 表示用に翻訳した値のままなら、保存済みの値を変えない
    const labelInput = editor.querySelector('[data-field="label"]');
    const label = labelInput.value.trim();
    if (label && label !== labelInput.dataset.shown) topic.label = label;
    const selectedWeight = Number(editor.querySelector('[data-field="weight"]:checked')?.value ?? topic.weight);
    if (selectedWeight !== Number(editor.querySelector('[data-weight-shown]').dataset.weightShown)) topic.weight = selectedWeight;
    const keywordsInput = editor.querySelector('[data-field="keywords"]');
    if (keywordsInput.dataset.hidden === '[]' || keywordsInput.value.trim() !== keywordsInput.dataset.shown) {
      const hidden = JSON.parse(keywordsInput.dataset.hidden || '[]');
      topic.keywords = [...new Set([...splitKeywords(keywordsInput.value), ...hidden])];
    }
    const excludeInput = editor.querySelector('[data-field="excludeKeywords"]');
    if (excludeInput && excludeInput.value.trim() !== excludeInput.dataset.shown) {
      topic.excludeKeywords = splitKeywords(excludeInput.value).map(word => word.slice(0, 60)).slice(0, 40);
    }
    const descriptionInput = editor.querySelector('[data-field="description"]');
    const description = descriptionInput.value.trim();
    if (descriptionInput.dataset.ja === undefined) {
      if (description !== (topic.description ?? '')) topic.description = description;
    } else if (description !== descriptionInput.dataset.shown) {
      // 英語の部分だけを編集した場合は、日本語の部分を残して組み合わせる
      topic.description = description ? `${descriptionInput.dataset.ja} ${description}` : descriptionInput.dataset.ja;
    }
  });
}

async function showSettings() {
  document.body.classList.add('is-detail');
  listView.hidden = true;
  detailView.hidden = true;
  savedView.hidden = true;
  settingsView.hidden = false;
  backButton.hidden = false;
  shareButton.hidden = true;
  saveButton.hidden = true;
  document.title = `${t('設定')} | Sivree`;
  window.scrollTo(0, 0);
  settingsView.innerHTML = `<div class="empty-state">${escapeHtml(t('読み込み中…'))}</div>`;
  try {
    const [profile, sources, config] = await Promise.all([
      fetch('/api/profile').then(r => r.json()),
      fetch('/api/sources').then(r => r.json()),
      // 埋め込みモデルの接続状況は変わりうるため、設定画面を開くたびに確認する
      fetch('/api/config').then(r => r.json()).catch(() => state.config)
    ]);
    profileDraft = { ...profile, excludedSources: profile.excludedSources ?? [], extraSources: profile.extraSources ?? [], regionOrder: profile.regionOrder ?? [] };
    // 空（未選択）は「すべて」を意味するため、画面ではすべて選んだ状態で表示する
    await loadChoiceOptions();
    if (!profileDraft.regions?.length) profileDraft.regions = choiceOptions.regions.map(option => option.value);
    if (!profileDraft.categories?.length) profileDraft.categories = choiceOptions.categories.map(option => option.value);
    profileDraftBase = JSON.parse(JSON.stringify(profileDraft));
    sourcesDraft = sources;
    state.config = config;
    renderSettings();
  } catch {
    settingsView.innerHTML = `<div class="empty-state"><strong>${escapeHtml(t('設定を読み込めませんでした'))}</strong>${escapeHtml(t('通信状況を確認してください。'))}</div>`;
  }
}

function setSourceEnabled(id, enabled) {
  const excluded = new Set(profileDraft.excludedSources);
  if (sourcesDraft.find(source => source.id === id)?.candidate) {
    // 候補は extraSources が正。オフにしたら excludedSources にも入れる（古い画面が設定を保存して移行がやり直されても、戻さないため）
    const extra = new Set(profileDraft.extraSources);
    if (enabled) { extra.add(id); excluded.delete(id); } else { extra.delete(id); excluded.add(id); }
    profileDraft.extraSources = [...extra];
  } else if (enabled) {
    excluded.delete(id);
  } else {
    excluded.add(id);
  }
  profileDraft.excludedSources = [...excluded];
}

function syncSourceControls() {
  const sources = new Map(sourcesDraft.map(source => [source.id, source]));
  settingsView.querySelectorAll('[data-source]').forEach(input => {
    input.checked = isSourceEnabled(sources.get(input.dataset.source));
    input.closest('.source-row').classList.toggle('is-off', !input.checked);
  });
}

// 情報源の件数の表示を、切り替えに合わせて更新する（入力中の位置を保つため全体は描き直さない）
function refreshSourceCounts() {
  settingsView.querySelectorAll('.source-group[data-type]').forEach((group) => {
    const sources = uniqueSources(sourcesDraft).filter(source => source.sourceType === group.dataset.type && inPrimarySourceCatalog(source) && !isOutOfRegion(source));
    const enabled = sources.filter(isSourceEnabled).length;
    group.querySelector('.source-group-head .source-count').textContent = `${enabled}/${sources.length}`;
    const button = group.querySelector('[data-action="toggle-group"]');
    if (button) button.textContent = enabled ? t('すべてオフ') : t('すべてオン');
  });
  const candidates = settingsView.querySelector('[data-candidates]');
  if (candidates) {
    candidates.querySelector('.source-group-head .source-count').textContent = candidateCount(sourcesDraft.filter(source => !inPrimarySourceCatalog(source) && !source.pack));
    candidates.querySelectorAll('.candidate-region, .candidate-kind').forEach(group => {
      const rows = [...group.querySelectorAll('[data-source]')];
      group.querySelector('.source-count').textContent = `${rows.filter(input => input.checked && !input.disabled).length}/${rows.filter(input => !input.disabled).length}`;
    });
  }
  settingsView.querySelectorAll('[data-pack]').forEach(pack => {
    const groups = professionalGroups(pack.dataset.pack);
    const sources = [...new Map(groups.flatMap(group => group.sources).map(source => [source.id, source])).values()];
    pack.querySelector('[data-pack-count]').textContent = selectionCount(sources);
    pack.querySelectorAll('[data-workflow-choice]').forEach(choice => {
    const group = groups.find(group => group.id === choice.dataset.workflowChoice);
    const eligible = group.sources.filter(source => !isOutOfRegion(source));
    const selected = eligible.filter(isSourceEnabled).length;
    choice.querySelector('[data-workflow-count]').textContent = t('選択済み {selected}/{total}件', { selected, total: eligible.length });
    choice.querySelectorAll('[data-workflow]').forEach(button => {
      button.disabled = button.dataset.enabled === 'true' ? selected === eligible.length : selected === 0;
    });
    });
  });
  const summary = settingsView.querySelector('.source-summary');
  if (summary) summary.innerHTML = sourceSummary();
}

settingsView.addEventListener('input', event => {
  if (!event.target.matches('[data-candidate-search]')) return;
  const candidates = settingsView.querySelector('.settings-pane');
  const query = event.target.value.trim().toLocaleLowerCase(locale());
  candidates.querySelectorAll('.source-row').forEach(row => {
    const source = sourcesDraft.find(source => source.id === row.querySelector('[data-source]').dataset.source);
    const searchable = [row.textContent, source.sourceName, source.label, source.subgroup, source.pack?.name, ...(source.workflows ?? []).map(workflow => t(workflow.name)), ...source.categories].join(' ').toLocaleLowerCase(locale());
    row.hidden = Boolean(query) && !searchable.includes(query);
  });
  candidates.querySelectorAll('.candidate-kind, .candidate-region, .professional-group, .source-pack, .specialist-packs, .source-candidates, .source-country, .source-group[data-type]').forEach(group => {
    group.hidden = Boolean(query) && ![...group.querySelectorAll('.source-row')].some(row => !row.hidden);
    if (group.matches('details')) {
      if (query && group.dataset.searchWasOpen === undefined) group.dataset.searchWasOpen = String(group.open);
      if (query && !group.hidden) group.open = true;
      if (!query && group.dataset.searchWasOpen !== undefined) {
        group.open = group.dataset.searchWasOpen === 'true';
        delete group.dataset.searchWasOpen;
      }
    }
  });
  candidates.querySelector('[data-candidate-empty]').hidden = [...candidates.querySelectorAll('.source-row')].some(row => !row.hidden);
});

/** 表示言語を切り替える。設定の入力途中の内容は保ったまま、画面全体を描き直す */
async function switchLanguage(lang) {
  if (lang === getLang()) return;
  const inSettings = !settingsView.hidden;
  if (inSettings && settingsPane === 'topics') collectSettings();
  await setLang(lang);
  updateToday();
  refreshInstallCard();
  if (!onboardingView.hidden) {
    document.title = `${t('ようこそ')} | Sivree`;
    renderOnboarding();
    return;
  }
  document.title = `${t('設定')} | Sivree`;
  await reloadFilters().catch(() => {});
  if (inSettings) renderSettings();
}

settingsView.addEventListener('change', (event) => {
  if (event.target.name === 'app-lang') {
    switchLanguage(event.target.value);
    return;
  }
  if (event.target.name === 'settings-pane') {
    if (settingsPane === 'topics') collectSettings();
    settingsPane = event.target.value;
    renderSettings();
    return;
  }
  if (event.target.matches('[data-source]')) {
    setSourceEnabled(event.target.dataset.source, event.target.checked);
    syncSourceControls();
    refreshSourceCounts();
    return;
  }
  if (event.target.matches('[data-field="enabled"]')) {
    event.target.closest('.topic-editor').classList.toggle('is-disabled', !event.target.checked);
  }
});

settingsView.addEventListener('change', (event) => {
  if (event.target.matches('[data-action="toggle-images"]')) setImagesOn(event.target.checked);
});

settingsView.addEventListener('click', async (event) => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!profileDraft || (!action && !event.target.closest('.choice'))) return;

  const choice = event.target.closest('.choice');
  if (choice) {
    const key = choice.closest('.choice-grid').dataset.kind;
    profileDraft[key] = toggleChoice(choice, profileDraft[key]);
    return;
  }

  if (action === 'move-region' || action === 'reset-region-order') {
    const button = event.target.closest('[data-action]');
    const { region, direction } = button.dataset;
    if (action === 'reset-region-order') {
      profileDraft.regionOrder = [];
    } else {
      const order = regionOrder();
      const index = order.indexOf(region);
      const target = index + (direction === 'up' ? -1 : 1);
      if (index < 0 || target < 0 || target >= order.length) return;
      [order[index], order[target]] = [order[target], order[index]];
      profileDraft.regionOrder = order;
    }
    // 国・地域の選択肢も新しい順に並べ直す。操作したボタンにフォーカスを戻す（動かせなくなったときは、反対向きのボタン）
    settingsView.querySelector('.settings-pane').innerHTML = renderScopePane();
    const pane = settingsView.querySelector('.settings-pane');
    const moveButton = way => [...pane.querySelectorAll('[data-action="move-region"]')].find(candidate => candidate.dataset.region === region && candidate.dataset.direction === way);
    const same = moveButton(direction);
    const other = moveButton(direction === 'up' ? 'down' : 'up');
    (same && !same.disabled ? same : other && !other.disabled ? other : pane.querySelector('[data-action="move-region"]:not([disabled])'))?.focus();
    return;
  }

  const workflowId = event.target.closest('[data-workflow]')?.dataset.workflow;
  if (workflowId) {
    const packId = event.target.closest('[data-pack]').dataset.pack;
    const group = professionalGroups(packId).find(group => group.id === workflowId);
    const enabled = event.target.closest('[data-workflow]').dataset.enabled === 'true';
    group.sources.filter(source => !isOutOfRegion(source)).forEach(source => setSourceEnabled(source.id, enabled));
    syncSourceControls();
    refreshSourceCounts();
    return;
  }

  if (action === 'edit-scope') {
    settingsPane = 'scope';
    renderSettings();
    settingsView.querySelector('.settings-tabs input:checked')?.focus();
  } else if (action === 'toggle-group') {
    const sources = sourcesDraft.filter(source => source.sourceType === event.target.closest('[data-type]').dataset.type && inPrimarySourceCatalog(source) && !isOutOfRegion(source));
    const turnOn = !sources.some(isSourceEnabled);
    sources.forEach(source => setSourceEnabled(source.id, turnOn));
    syncSourceControls();
    refreshSourceCounts();
  } else if (action === 'add-topic') {
    collectSettings();
    profileDraft.topics.push({
      id: `custom-${Date.now().toString(36)}`, label: t('新しいトピック'), enabled: true, weight: 1, keywords: [], description: '',
      alsoRequires: [], alsoRequiresRegions: [], regions: [], sourceTypes: [], sources: [], boostOnly: false
    });
    renderSettings();
    settingsView.querySelector('.topic-editor:last-of-type .topic-label')?.select();
  } else if (action === 'delete-topic') {
    collectSettings();
    const index = Number(event.target.closest('.topic-editor').dataset.index);
    profileDraft.topics.splice(index, 1);
    renderSettings();
  } else if (action === 'install-app') {
    await startInstall(event.target.closest('[data-action]'));
  } else if (action === 'copy-settings') {
    try {
      const text = JSON.stringify(await fetch('/api/profile').then(r => r.json()));
      await navigator.clipboard.writeText(text);
      showToast(t('設定をコピーしました'));
    } catch {
      showToast(t('保存できませんでした'));
    }
  } else if (action === 'paste-settings') {
    const box = settingsView.querySelector('.paste-box');
    box.hidden = !box.hidden;
    if (!box.hidden) box.querySelector('textarea').focus();
  } else if (action === 'import-settings') {
    const text = settingsView.querySelector('.paste-box textarea').value.trim();
    try {
      const parsed = JSON.parse(text);
      window.SivreeSync?.prepare();
      await importProfile(parsed);
      showToast(t('設定を読み込みました'));
      await reloadFilters().catch(() => {});
      state.items = [];
      showSettings();
    } catch {
      showToast(t('設定の形式が正しくありません'));
    }
  } else if (action === 'sync-connect' || action === 'sync-now') {
    await runSync(() => window.SivreeSync.connect());
  } else if (action === 'sync-disconnect') {
    await window.SivreeSync.disconnect();
    renderSettings();
  } else if (action === 'sync-delete') {
    if (!confirm(t('ドライブの保存データを削除しますか？この端末の設定は残ります。'))) return;
    try {
      await window.SivreeSync.deleteRemote();
      showToast(t('削除しました'));
    } catch (error) {
      showToast(t(error?.message === 'popup' || error?.message === 'auth' ? 'もう一度押すと、Google のログイン画面を開きます。' : '同期できませんでした'));
    }
  } else if (action === 'undo-adjustment') {
    // 入力途中のトピックの内容を下書きに取り込んでから、戻して描き直す
    if (settingsPane === 'topics') collectSettings();
    profileDraft = SivreeInterest.undo(profileDraft, event.target.closest('[data-action]').dataset.id);
    renderSettings();
  } else if (action === 'restore-hidden') {
    try {
      await updateProfile(profile => ({ ...profile, hiddenItems: [] }));
      profileDraft.hiddenItems = [];
      state.items = [];
      renderSettings();
    } catch {
      showToast(t('保存できませんでした'));
    }
  } else if (action === 'reset-profile') {
    if (!confirm(t('地域・分野、情報源、関心トピックを初期設定に戻し、最初の質問からやり直しますか？'))) return;
    const response = await fetch('/api/profile/reset', { method: 'POST' });
    if (!response.ok) { showToast(t('保存できませんでした')); return; }
    onboarding.step = 1;
    onboarding.regions = [];
    onboarding.categories = [];
    state.regionOrderPref = [];
    state.needsOnboarding = true;
    location.hash = '#/';
    route();
  } else if (action === 'save-profile') {
    collectSettings();
    if (!profileDraft.regions.length || !profileDraft.categories.length) {
      showToast(t('地域と分野をそれぞれ1つ以上選んでください'));
      return;
    }
    if (!sourcesDraft.some(isSourceEnabled)) {
      showToast(t('情報源を1つ以上オンにしてください'));
      return;
    }
    profileDraft.topics = profileDraft.topics.filter(topic => topic.keywords.length || topic.description || topic.sources?.length);
    // 同期が有効なら、このタップのうちに Google の許可を取り、保存した設定をドライブにも反映する
    window.SivreeSync?.prepare();
    // Capture the draft before awaiting; sync events must not replace saved data.
    const draft = JSON.parse(JSON.stringify(profileDraft));
    const base = profileDraftBase;
    try {
      const profile = await updateProfile(current => {
        const next = { ...current };
        for (const key of ['regions', 'categories', 'topics', 'excludedSources', 'extraSources', 'candidatesSeenAt', 'adjustments']) {
          next[key] = applyDraftChanges(base[key], draft[key], current[key]);
        }
        // 地域の並び順は、要素ごとに合わせず、ひとまとまりの値として扱う（この画面で変えたときだけ上書きする）
        if (JSON.stringify(base.regionOrder ?? []) !== JSON.stringify(draft.regionOrder ?? [])) next.regionOrder = draft.regionOrder ?? [];
        return next;
      });
      setSaved(profile.savedItems);
    } catch {
      showToast(t('保存できませんでした'));
      return;
    }
    await reloadFilters().catch(() => {});
    // 関心トピックを編集した場合は、結果を確かめられるようマイニュースを開く
    if (settingsPane === 'topics') {
      state.tab = FOR_YOU_TAB;
      saveListState();
      tabsEl.querySelectorAll('.tab').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tab === FOR_YOU_TAB)));
    }
    state.items = [];
    listScrollY = 0;
    // Dismiss the mobile keyboard, finish navigation, then start the notice's
    // display time. Slow filter loads must not consume its visibility window.
    document.activeElement?.blur();
    location.hash = '#/';
    route();
    showToast(t('保存しました'));
    refreshNews();
  }
});

settingsButton.addEventListener('click', () => {
  listScrollY = window.scrollY;
  openedFromList = true;
  location.hash = '#/settings';
});

savedButton.addEventListener('click', () => {
  listScrollY = window.scrollY;
  openedFromList = true;
  location.hash = '#/saved';
});

/**
 * 戻る先の画面。右スワイプの間、ページの下から見せるために、画面を離れたときの位置と一緒に覚える
 * （docTop は文書の中での上端。戻ったとき一覧は listScrollY、ほかの画面は先頭から表示される）
 */
let previousScreen = null;
const screens = () => [listView, detailView, savedView, settingsView];

/**
 * スワイプ中だけ付けた見た目を外す。画面の切り替え（route）でも必ず呼ぶ。
 * stay: 戻らずにその場に残ったページ。外したときに登場の動き（slide-in）が再生されないよう止めておく
 */
function clearSwipe(stay = null) {
  document.documentElement.classList.remove('is-swiping');
  for (const view of screens()) {
    view.classList.remove('swipe-top', 'swipe-under', 'swipe-animating');
    for (const prop of ['transform', 'top', 'left', 'width', '--swipe-left', '--swipe-top', '--shade', 'animation']) view.style.removeProperty(prop);
  }
  if (stay) stay.style.animation = 'none';
  for (const bar of document.querySelectorAll('.read-bar')) {
    for (const prop of ['position', 'top', 'bottom']) bar.style.removeProperty(prop);
  }
}

// 記事などの画面で右へスワイプすると前の画面に戻る。ページが指に付いて動き、下から戻る先の画面が見える。
// ニュースアプリと同じく、画面のどこから始めてもよい
{
  // ブラウザで開いているときは、左端の帯をブラウザ自身の「戻る」に任せる（両方が動くと2画面戻ってしまう）
  const BROWSER_EDGE = 24;
  // 向きを判断するまでに動かす距離。最初の数ピクセルは斜めにぶれるので、それだけでは取り消さない
  const DECIDE = 12;
  // 離したときに戻り切る条件: 幅の35%を超えたか、右へ素早く払った
  const COMPLETE_RATIO = 0.35;
  const FLICK = 0.45; // px/ms
  const SETTLE_MS = 220;
  // 下の画面は少し左に寄せた位置から追いかけてくる（奥行きの見た目）
  const PARALLAX = 30; // %
  const SHADE = 0.18;
  const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  const viewportWidth = () => document.documentElement.clientWidth || window.innerWidth;
  let swipe = null;

  function begin() {
    const page = [detailView, savedView, settingsView].find(view => !view.hidden);
    if (!page) return false;
    const rect = page.getBoundingClientRect();
    // 画面に固定した下端のボタンは、ページと一緒に動くよう一時的にページの中の位置に置き直す
    for (const bar of page.querySelectorAll('.read-bar')) {
      const top = bar.getBoundingClientRect().top - rect.top;
      Object.assign(bar.style, { position: 'absolute', top: `${top}px`, bottom: 'auto' });
    }
    page.style.setProperty('--swipe-left', `${rect.left}px`);
    page.style.setProperty('--swipe-top', `${rect.top}px`);
    page.classList.add('swipe-top');
    document.documentElement.classList.add('is-swiping');
    const prev = previousScreen;
    let under = null;
    if (openedFromList && prev && prev.view !== page && prev.view.childElementCount) {
      under = prev.view;
      const scroll = under === listView ? listScrollY : 0;
      under.hidden = false;
      under.classList.add('swipe-under');
      Object.assign(under.style, { top: `${prev.docTop - scroll}px`, left: `${prev.left}px`, width: `${prev.width}px` });
    }
    Object.assign(swipe, { page, under });
    return true;
  }

  function follow(dx) {
    const shift = Math.max(0, dx);
    const progress = Math.min(1, shift / viewportWidth());
    swipe.page.style.transform = `translateX(${shift}px)`;
    if (swipe.under) {
      swipe.under.style.transform = `translateX(${(progress - 1) * PARALLAX}%)`;
      swipe.under.style.setProperty('--shade', String(SHADE * (1 - progress)));
    }
  }

  function settle(complete) {
    const { page, under } = swipe;
    swipe = null;
    page.classList.add('swipe-animating');
    under?.classList.add('swipe-animating');
    // 動きの設定を先に反映させてから終点を指定する（同時に指定すると、動かずに飛ぶ）
    void page.offsetWidth;
    page.style.transform = `translateX(${complete ? viewportWidth() : 0}px)`;
    if (under) {
      under.style.transform = `translateX(${complete ? 0 : -PARALLAX}%)`;
      under.style.setProperty('--shade', String(complete ? 0 : SHADE));
    }
    setTimeout(() => {
      if (!complete) {
        clearSwipe(page);
        if (under) under.hidden = true;
        return;
      }
      // 戻った先の画面の表示（route）が見た目を外す。画面が切り替わらなかったときだけここで元に戻す
      backButton.click();
      setTimeout(() => {
        if (!page.classList.contains('swipe-top')) return;
        clearSwipe(page);
        if (under) under.hidden = true;
      }, 1000);
    }, SETTLE_MS);
  }

  document.addEventListener('touchstart', (event) => {
    if (swipe?.page) return;
    const touch = event.touches[0];
    const ok = event.touches.length === 1 && !backButton.hidden
      && (standalone() || touch.clientX > BROWSER_EDGE)
      // 入力欄の中の操作や、横に動かせる部品の操作は戻る操作にしない
      && !event.target.closest?.('input, textarea, select, .sheet, [data-no-swipe]');
    swipe = ok ? { x: touch.clientX, y: touch.clientY, horizontal: false, lastX: touch.clientX, lastT: event.timeStamp, v: 0 } : null;
  }, { passive: true });

  // 横に動かしている間は縦にスクロールさせないため、passive にしない
  document.addEventListener('touchmove', (event) => {
    if (!swipe) return;
    const x = event.touches[0].clientX;
    const dx = x - swipe.x;
    const dy = Math.abs(event.touches[0].clientY - swipe.y);
    if (!swipe.horizontal) {
      if (Math.max(Math.abs(dx), dy) < DECIDE) return;
      // 縦のスクロール（斜めも含む）か、左向きの動きなら対象外にする
      if (dy * 1.5 > Math.abs(dx) || dx < 0 || window.getSelection?.().toString()) { swipe = null; return; }
      swipe.horizontal = true;
      if (!begin()) { swipe = null; return; }
    }
    if (event.cancelable) event.preventDefault();
    const dt = event.timeStamp - swipe.lastT;
    if (dt > 0) swipe.v = (x - swipe.lastX) / dt;
    Object.assign(swipe, { lastX: x, lastT: event.timeStamp });
    follow(dx);
  }, { passive: false });

  document.addEventListener('touchend', (event) => {
    if (!swipe?.page) { swipe = null; return; }
    const dx = event.changedTouches[0].clientX - swipe.x;
    // 止めてから離したときは、払った勢いとみなさない
    if (event.timeStamp - swipe.lastT > 80) swipe.v = 0;
    const flicked = swipe.v > FLICK && dx > 30;
    settle(swipe.v > -0.2 && (dx > viewportWidth() * COMPLETE_RATIO || flicked));
  }, { passive: true });

  document.addEventListener('touchcancel', () => { if (swipe?.page) settle(false); else swipe = null; }, { passive: true });
}

// ---------- ルーティング ----------

function route() {
  const leaving = screens().find(view => !view.hidden && !view.classList.contains('swipe-under'));
  clearSwipe();
  if (leaving) {
    const rect = leaving.getBoundingClientRect();
    previousScreen = { view: leaving, docTop: rect.top + window.scrollY, left: rect.left, width: rect.width };
  }
  const match = location.hash.match(/^#\/article\/([^/?#]+)/);
  // 初回は、地域と分野の質問に答えてから一覧を表示する（共有された記事のリンクはそのまま開く）
  if (state.needsOnboarding && !match) {
    showOnboarding();
  } else if (location.hash === '#/settings') {
    showSettings();
  } else if (location.hash === '#/saved') {
    showSaved();
  } else if (location.hash === '#/history') {
    showHistory();
  } else if (match) {
    showDetail(decodeURIComponent(match[1]));
  } else {
    showList();
    openedFromList = false;
  }
}

window.addEventListener('hashchange', route);

// ロゴを押したら、一覧の先頭に戻って最新のデータを読み直す
document.getElementById('brand').addEventListener('click', () => {
  setTimeout(() => {
    if (state.needsOnboarding || !listView || listView.hidden) return;
    reloadData();
  }, 0);
});

// Check for updates on return. The list changes without a tap only while it is untouched at the top (untouchedList).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || state.needsOnboarding || listView.hidden) return;
  if (window.scrollY <= 40) untouchedSince = Date.now();
  if (Date.now() - lastUpdateCheck > STALE_AFTER) checkForUpdates();
});

// An open app can discover new data too, without changing the active list.
setInterval(() => {
  if (document.visibilityState === 'visible' && !state.needsOnboarding && Date.now() - lastUpdateCheck > STALE_AFTER) checkForUpdates();
}, 60_000);

function updateToday() {
  todayEl.textContent = new Date().toLocaleDateString(locale(), { month: 'long', day: 'numeric', weekday: 'long' });
}

(async () => {
  await i18nReady;
  updateToday();
  restoreListState();
  status.textContent = t('読み込み中…');

  const [categories] = await Promise.all([
    fetch('/api/filters').then(r => r.json()).then((filters) => { renderFilterOptions(filters); return filters.categories ?? []; }).catch(() => []),
    fetch('/api/config').then(r => r.json()).then(config => { state.config = config; state.summaryEnabled = Boolean(config.summaryEnabled); }).catch(() => {}),
    fetch('/api/profile').then(r => r.json()).then(profile => { state.needsOnboarding = profile.onboarded === false; setSaved(profile.savedItems); }).catch(() => {})
  ]);
  renderTabs(categories);
  syncFilterControls();
  refineRegionOrder();
  route();
  // ほかの端末で変えた設定は、タップして同期するまで読み込めない
  if (window.SivreeSync?.needsAuth()) {
    syncButton.hidden = false;
    showToast(t('ドライブの設定をまだ確認していません'), { label: t('今すぐ同期'), run: syncFromTap });
  }
  // 記事を表示する前に置く（後から出すと、読み始めたカードがずれる）
  if (!state.needsOnboarding) showInstallCard();
  if (!state.needsOnboarding) await refreshNews();
  prepareOfflineShell();
})();
