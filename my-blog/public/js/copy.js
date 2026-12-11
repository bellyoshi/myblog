// コードの枠（pre.code）の右上に「コピー」ボタンを付ける
(function () {
  var css = document.createElement("style");
  css.textContent =
    ".codewrap{position:relative}" +
    ".codewrap .copybtn{position:absolute;top:6px;right:6px;padding:2px 10px;font-size:12px;" +
    "font-family:inherit;line-height:1.6;color:#e6e9ef;background:rgba(255,255,255,.12);" +
    "border:1px solid rgba(255,255,255,.35);border-radius:4px;cursor:pointer;opacity:.75}" +
    ".codewrap .copybtn:hover{opacity:1;background:rgba(255,255,255,.22)}" +
    ".codewrap .copybtn.done{background:#2f7d4f;border-color:#2f7d4f;opacity:1}";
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
      copyText(pre.textContent).then(function () {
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
