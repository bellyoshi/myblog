// 窓のプログラムで使える API を、作品集のために足す。data.js（ActBa64 の webgui の部品）のあとに読む
// ここに書いた関数は、窓を動かす iframe の中で window.js のすぐ後に動く。W・ld32・sp などは actba64 -js の出力のもの
// 無いもの: ボタンや入力欄の部品、メニュー、ダイアログ、DirectX
'use strict';
DATA.gui['window.js'] += '\n(' + function () {
'use strict';
var HWND = 0x100, canvas = document.getElementById('screen');
var width = 0, height = 0, proc = 0, classes = {}, baseSp = 0, stopped = false, longs = {};

// 仮の置き場所をスタックに取って f(番地) を呼ぶ。レジスターとスタックは元に戻す（戻り値の ax はそのまま）
function scratch(size, f) {
  var s = [sp, bp, cx, ch, dx, dh, r8, r8h, r9, r9h], r;
  sp = (sp - size - 256) & ~15;
  r = f(sp + 256);
  sp = s[0]; bp = s[1]; cx = s[2]; ch = s[3]; dx = s[4]; dh = s[5]; r8 = s[6]; r8h = s[7]; r9 = s[8]; r9h = s[9];
  return r;
}
function call(f, a, b, c, d, e) {
  cx = a; dx = b; r8 = c; r9 = d;
  if (e !== undefined) st32(sp + 32, e);   // argL(4)
  f();
}
function ansi(p) { return latin1ToStr(cstr(p)); }

// ---- 窓 ----
var create = W.CreateWindowExW, register = W.RegisterClassExW, getMessage = W.GetMessageW, quit = W.PostQuitMessage;
W.RegisterClassExW = function () { classes[wstr(ld32(cx + 64)).toLowerCase()] = ld32(cx + 8); register(); };
W.CreateWindowExW = function () {
  var w = argL(6), h = argL(7), p = classes[wstr(dx).toLowerCase()];
  if (p && !proc) { proc = p; width = w; height = h; }
  create();
};
W.RegisterClassExA = function () {
  var from = cx;
  scratch(600, function (p) {
    U8.copyWithin(p, from, from + 80);
    putWZ(p + 80, ansi(ld32(from + 64))); st32(p + 64, p + 80); st32(p + 68, 0);
    cx = p; W.RegisterClassExW();
  });
};
W.CreateWindowExA = function () {
  // 5 つ目からの引数はスタックにあるので、字の置き場所だけを、ずっと下に借りる
  var c = ansi(dx), t = ansi(r8), d0 = dx, t0 = r8, p = (sp - 65536) & ~15;
  putWZ(p, c); putWZ(p + 1024, t.slice(0, 400));
  dx = p; r8 = p + 1024;
  W.CreateWindowExW();
  dx = d0; r8 = t0;
};
W.GetMessageW = W.GetMessageA = function () { baseSp = sp; getMessage(); };
W.DefWindowProcA = W.DefWindowProcW; W.DispatchMessageA = W.DispatchMessageW;
W.PostQuitMessage = function () { stopped = true; quit(); };
var error = GUI.error;
GUI.error = function (e) { stopped = true; error(e); };
function send(msg, wp, lp) {
  var sp0 = sp, bp0 = bp;
  sp = ((sp - 32) & ~15) - 8;
  cx = HWND; ch = 0; dx = msg; dh = 0; r8 = wp; r8h = 0; r9 = lp; r9h = 0;
  callp(proc);
  sp = sp0; bp = bp0;
}
W.DestroyWindow = function () { send(2, 0, 0); ret32(1); };
W.SetCapture = W.ReleaseCapture = function () { ret32(1); };   // window.js が、押している間はいつも追いかけている
W.GetClientRect = function () { st32(dx, 0); st32(dx + 4, 0); st32(dx + 8, width); st32(dx + 12, height); ret32(1); };
W.SetWindowTextW = function () { GUI.notice(wstr(dx)); ret32(1); };   // 題は、ページの上の帯に出す
W.GetWindowLongPtrW = function () { var v = longs[dx] || [0, 0]; ax = v[0]; ah = v[1]; };
W.SetWindowLongPtrW = function () { var v = longs[dx] || [0, 0]; longs[dx] = [r8, r8h]; ax = v[0]; ah = v[1]; };
// 知らせるだけのもの（OK のボタン 1 つ）。閉じるのを待たずに戻る
W.MessageBoxW = function () {
  if ((r9 & 15) !== 0) throw new Error('MessageBox は OK だけのものしか使えません');
  var old = document.getElementById('box'), box = document.createElement('div'), b = document.createElement('button');
  if (old) old.remove();
  box.id = 'box'; box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);padding:16px 24px;background:#fff;color:#000;border:2px solid #1177bb;font:16px/1.6 sans-serif;text-align:center;white-space:pre-wrap;max-width:80%';
  box.textContent = wstr(dx) + '\n'; b.textContent = 'OK'; b.style.cssText = 'font:inherit;padding:2px 24px;margin-top:8px';
  b.onclick = function () { box.remove(); canvas.focus(); };
  box.append(b); document.body.append(box); b.focus();
  ret32(1);
};

// ---- 文字（WM_CHAR） ----
var CHARS = { Enter: 13, Backspace: 8, Tab: 9, Escape: 27 };
canvas.addEventListener('keydown', function (e) {
  var c = e.key.length === 1 ? e.key.charCodeAt(0) : CHARS[e.key];
  if (!c || e.ctrlKey || e.altKey || e.metaKey || stopped || !proc || !baseSp) return;
  sp = baseSp;
  try { send(0x102, c, 1); } catch (x) { console.error(x); GUI.error(x); }
});

// ---- 図形と字 ----
function polygon(hdc, pts) {
  scratch(8 * pts.length, function (p) {
    pts.forEach(function (q, i) { st32(p + 8 * i, q[0]); st32(p + 8 * i + 4, q[1]); });
    call(W.Polygon, hdc, p, pts.length, 0);
  });
}
W.Rectangle = function () {
  var l = dx, t = r8, r = r9 - 1, b = argL(4) - 1;
  polygon(cx, [[l, t], [r, t], [r, b], [l, b]]);
};
W.RoundRect = function () {
  var l = dx, t = r8, r = r9 - 1, b = argL(4) - 1, rx = argL(5) / 2, ry = argL(6) / 2, pts = [];
  [[r - rx, t + ry, -90], [r - rx, b - ry, 0], [l + rx, b - ry, 90], [l + rx, t + ry, 180]].forEach(function (c) {
    for (var a = 0; a <= 90; a += 15) {
      var k = (c[2] + a) * Math.PI / 180;
      pts.push([Math.round(c[0] + rx * Math.cos(k)), Math.round(c[1] + ry * Math.sin(k))]);
    }
  });
  polygon(cx, pts);
};
var brushes = {}, SYS = { 5: 0xffffff, 8: 0, 15: 0xf0f0f0, 16: 0xa0a0a0 };
W.GetSysColorBrush = function () {
  var n = cx, c0 = cx;
  if (!brushes[n]) { cx = n in SYS ? SYS[n] : 0xf0f0f0; W.CreateSolidBrush(); brushes[n] = ax; cx = c0; }
  ret32(brushes[n]);
};
// 使えるもの: 左・中・右（1, 2）、1 行（0x20）のときの縦の中（4）・下（8）、改行、大きさを測るだけ（0x400）。折り返しは無い
W.DrawTextW = function () {
  var hdc = cx, n = r8, rc = r9, f = argL(4), s = wstr(dx), total = 0;
  if (n >= 0) { s = ''; for (var i = 0; i < n; i++) s += String.fromCharCode(U8[dx + 2 * i] | (U8[dx + 2 * i + 1] << 8)); }
  var l = ld32(rc), t = ld32(rc + 4), r = ld32(rc + 8), b = ld32(rc + 12);
  var lines = f & 0x20 ? [s.replace(/\r?\n/g, ' ')] : s.split(/\r?\n/), wide = 0;
  scratch(2 * s.length + 64, function (p) {
    lines.forEach(function (q) {
      putWZ(p + 16, q || ' ');
      call(W.GetTextExtentPoint32W, hdc, p + 16, (q || ' ').length, p);
      var w = q ? ld32(p) : 0, h = ld32(p + 4), x = f & 1 ? l + ((r - l - w) >> 1) : f & 2 ? r - w : l, y = t + total;
      if (f & 0x20) y = f & 4 ? t + ((b - t - h) >> 1) : f & 8 ? b - h : t;
      if (q && !(f & 0x400)) call(W.TextOutW, hdc, x, y, p + 16, q.length);
      total += h; wide = Math.max(wide, w);
    });
  });
  if (f & 0x400) { st32(rc + 8, l + wide); st32(rc + 12, t + total); }
  ret32(total);
};

// BMP ファイルを読む（圧縮の無い 8・24・32 ビット。大きさはそのまま）。ファイルはリンクの &file= で渡す
W.LoadImageW = function () {
  if (r8 !== 0 || (argL(5) & 0x10) === 0) throw new Error('LoadImage は BMP ファイルだけです');
  var H = HOST_OVERRIDE, fd = H.open(wstr(dx), false), make = document.createElement, pic = null;
  if (fd < 0) { ret32(0); return; }
  var b = new Uint8Array(H.size(fd)), v = new DataView(b.buffer);
  H.read(fd, b, b.length); H.close(fd);
  if (b.length < 54 || b[0] !== 0x42 || b[1] !== 0x4d) { ret32(0); return; }
  var w = v.getInt32(18, true), rows = v.getInt32(22, true), h = Math.abs(rows), bits = v.getUint16(28, true);
  var from = v.getUint32(10, true), pal = 14 + v.getUint32(14, true), line = ((w * bits + 31) >> 5) * 4;
  if ((bits !== 8 && bits !== 24 && bits !== 32) || v.getUint32(30, true) !== 0) throw new Error('この形の BMP は読めません');
  if (w <= 0 || from + line * h > b.length) { ret32(0); return; }
  var c = document.createElement('canvas'), ctx, img;
  c.width = w; c.height = h; ctx = c.getContext('2d'); img = ctx.createImageData(w, h);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var at = from + (rows > 0 ? h - 1 - y : y) * line + x * (bits >> 3), to = (y * w + x) * 4;
    if (bits === 8) at = pal + 4 * b[at];
    img.data[to] = b[at + 2]; img.data[to + 1] = b[at + 1]; img.data[to + 2] = b[at]; img.data[to + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // gdi.js が作るビットマップの canvas を受け取って、そこへ写す
  document.createElement = function () { return pic = make.apply(document, arguments); };
  try { scratch(0, function () { call(W.CreateCompatibleBitmap, 0, w, h, 0); }); } finally { delete document.createElement; }
  pic.getContext('2d').drawImage(c, 0, 0);
};

// A 版。UTF-8 の字を UTF-16 に直して、W 版を呼ぶ
function wide(p, n, go) {
  var t = '', i;
  if (n < 0) t = ansi(p);
  else { for (i = 0; i < n; i++) t += String.fromCharCode(U8[p + i]); t = latin1ToStr(t); }
  scratch(2 * t.length + 16, function (q) { putWZ(q, t); go(q, t.length); });
}
W.TextOutA = function () {
  var hdc = cx, x = dx, y = r8;
  wide(r9, argL(4), function (q, n) { call(W.TextOutW, hdc, x, y, q, n); });
};
W.GetTextExtentPoint32A = function () {
  var hdc = cx, out = r9;
  wide(dx, r8, function (q, n) { call(W.GetTextExtentPoint32W, hdc, q, n, out); });
};
W.DrawTextA = function () {
  var hdc = cx, rc = r9, f = argL(4);
  wide(dx, r8, function (q, n) { call(W.DrawTextW, hdc, q, n, rc, f); });
};

// ---- 音（16 ビットのモノラル） ----
var play = W.PlaySoundW, audio = null, playing = null;
function wake() {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!audio && Ctx) audio = new Ctx();
  if (audio && audio.state === 'suspended') audio.resume();
}
canvas.addEventListener('pointerdown', wake, true); canvas.addEventListener('keydown', wake, true);
W.PlaySoundW = function () {
  var p = cx, at = p + 12, n, b, d;
  if (p !== 0 && ((r8 & 4) === 0 || U8[p + 34] !== 16)) { play(); return; }
  if (playing) { playing.stop(); playing = null; }
  if (p === 0) { play(); return; }
  ret32(1);
  if (!audio) return;
  if (U8[p + 22] !== 1) throw new Error('PlaySound はモノラルだけです');
  while (ld32(at) !== 0x61746164) at += 8 + ld32(at + 4);   // "data"
  n = ld32(at + 4) >> 1;
  b = audio.createBuffer(1, n, ld32(p + 24)); d = b.getChannelData(0);
  for (var i = 0; i < n; i++) d[i] = ((U8[at + 8 + 2 * i] | (U8[at + 9 + 2 * i] << 8)) << 16 >> 16) / 32768;
  playing = audio.createBufferSource(); playing.buffer = b; playing.connect(audio.destination); playing.start();
};
} + ')();\n';
