// コードの枠（pre.code）の右上に「コピー」ボタンを付ける
// 亀講座・基本講座・究極の疑問講座では、枠の下に「プレイグラウンドで確かめる」のリンクも付ける
(function () {
  var css = document.createElement("style");
  css.textContent =
    ".codewrap{position:relative}" +
    ".codewrap .copybtn{position:absolute;top:6px;right:6px;padding:2px 10px;font-size:12px;" +
    "font-family:inherit;line-height:1.6;color:#e6e9ef;background:rgba(255,255,255,.12);" +
    "border:1px solid rgba(255,255,255,.35);border-radius:4px;cursor:pointer;opacity:.75}" +
    ".codewrap .copybtn:hover{opacity:1;background:rgba(255,255,255,.22)}" +
    ".codewrap .copybtn.done{background:#2f7d4f;border-color:#2f7d4f;opacity:1}" +
    ".codewrap .playlink{margin:-.9em 0 1.4em;text-align:right;font-size:13px}" +
    "pre.code details.fold summary{cursor:pointer;color:#9fb3c8;list-style-position:inside}" +
    "pre.code details.fold[open] summary{margin-bottom:.2em}";
  document.head.appendChild(css);

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      // 使えないときや断られたときは、昔のやり方でもう一度
      return navigator.clipboard.writeText(text).catch(function () {
        return copyOld(text);
      });
    }
    return copyOld(text);
  }

  // http のページなど、Clipboard API が使えないとき
  function copyOld(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      ok ? resolve() : reject();
    });
  }

  // 折りたたみ（details）の見出しはコピーしない。見出しのところで改行する
  function codeText(pre) {
    var c = pre.cloneNode(true);
    c.querySelectorAll("summary").forEach(function (s) {
      s.parentNode.replaceChild(document.createTextNode("\n"), s);
    });
    return c.textContent;
  }

  // ソースを # のあとに入れて渡す（受け取るのは /actba64/playground/page.js）
  //   data-play="#5-race"      単独では動かないソースの、かわりに開く先
  //   data-file="seiseki.txt"  プログラムが Open するファイル（ページと同じフォルダー）
  //   「a.abp で足す・変える所」「a.abp より」  ページと同じフォルダーに置いた a.abp の全体を開く
  function playLink(pre) {
    var dir = location.pathname.replace(/[^\/]*$/, "");
    var cap = pre.parentNode.previousElementSibling;
    var part = cap && cap.className === "cap" && /^(\S+\.abp) (?:で足す|より)/.exec(cap.textContent);
    var code = codeText(pre), hash = pre.getAttribute("data-play");
    if (!hash && part) hash = "#src=" + encodeURIComponent(dir + part[1]);
    // 基本講座で #console の無いソースは、動かないまちがいの例
    if (!hash && dir.indexOf("/basic/") === 0 && code.indexOf("#console") < 0) return null;
    if (!hash) hash = "#code=" + encodeURIComponent(code);
    var file = pre.getAttribute("data-file");
    if (file) hash += "&file=" + encodeURIComponent(dir + file);

    var p = document.createElement("div"), a = document.createElement("a");
    p.className = "playlink";
    a.href = "/actba64/playground/" + hash;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = part ? "▶ " + part[1] + " の全体をプレイグラウンドで確かめる" : "▶ プレイグラウンドで確かめる";
    p.appendChild(a);
    return p;
  }

  document.querySelectorAll("pre.code").forEach(function (pre) {
    var wrap = document.createElement("div");
    wrap.className = "codewrap";
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copybtn";
    btn.textContent = "コピー";
    btn.addEventListener("click", function () {
      copyText(codeText(pre)).then(function () {
        btn.textContent = "コピーしました";
        btn.classList.add("done");
        setTimeout(function () {
          btn.textContent = "コピー";
          btn.classList.remove("done");
        }, 1500);
      }, function () {
        btn.textContent = "コピーできません";
      });
    });
    wrap.appendChild(btn);
    if (/^\/(kame|basic|question)\//.test(location.pathname)) {
      var link = playLink(pre);
      if (link) wrap.appendChild(link);
    }
  });
})();

// ブログと同じフッターをページの最後に付ける（中身は layouts/partials/retro-footer.html）
(function () {
  fetch("/js/site-foot.html").then(function (r) {
    return r.ok ? r.text() : "";
  }).then(function (html) {
    if (html) document.body.insertAdjacentHTML("beforeend", html);
  }).catch(function () {});
})();
