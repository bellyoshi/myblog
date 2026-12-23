// コードの枠（pre.code）の右上に「コピー」ボタンを付ける
(function () {
  var css = document.createElement("style");
  css.textContent =
    ".codewrap{position:relative}" +
    ".codewrap .copybtn{position:absolute;top:6px;right:6px;padding:2px 10px;font-size:12px;" +
    "font-family:inherit;line-height:1.6;color:#e6e9ef;background:rgba(255,255,255,.12);" +
    "border:1px solid rgba(255,255,255,.35);border-radius:4px;cursor:pointer;opacity:.75}" +
    ".codewrap .copybtn:hover{opacity:1;background:rgba(255,255,255,.22)}" +
    ".codewrap .copybtn.done{background:#2f7d4f;border-color:#2f7d4f;opacity:1}" +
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
