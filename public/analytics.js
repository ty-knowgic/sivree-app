// 利用者数を数えるだけの匿名計測（Cloudflare Web Analytics）。
// Cookie も端末の識別子も使わず、記事の内容・設定・検索語は送らない。見るのはページ表示数と訪問数だけ。
// TOKEN が空のあいだは何も読み込まない。ブラウザの「トラッキング拒否」（DNT / GPC）がオンの端末でも読み込まない。
(function () {
  var TOKEN = '72cbe105194a4f0782e933af5526891f';
  if (!TOKEN) return;
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  var started = false;
  function start() {
    if (started) return;
    started = true;
    var script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN }));
    document.head.appendChild(script);
  }
  // 一覧が見えてから読み込む（表示を遅らせない）。来なければ 6 秒後に読み込む
  window.addEventListener('sivree:list-ready', start, { once: true });
  setTimeout(start, 6000);
})();
