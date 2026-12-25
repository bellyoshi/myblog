// プレイグラウンドのページの動き。DATA（Worker・コンパイラー・Include・サンプル）は data.js にある（build.mjs が作る）
'use strict';
var $ = function (id) { return document.getElementById(id); };
var LIVE = self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined';   // 実行中に Input できるか
var runner = null, sab = null, decoder = null, t0 = 0;

// メモリーは MB
function makeWorker(js, mem, stack) {
  var head = 'var JSRT_MEM=' + mem * 1048576 + ',JSRT_STACK=' + stack * 1048576 + ';\n';
  var url = URL.createObjectURL(new Blob([head, DATA.worker, js], { type: 'text/javascript' }));
  var w = new Worker(url);
  setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  return w;
}

$('stdinBox').hidden = LIVE;
// #code=（encodeURIComponent したソース）で開くと、そのソースが入った状態になる。動かすのは「実行」を押してから
if (location.hash.indexOf('#code=') === 0) {
  try {
    DATA.samples.unshift({ name: 'リンクのソース', source: decodeURIComponent(location.hash.slice(6)), stdin: '' });
  } catch (e) { /* 壊れたリンクなら、いつものサンプルで開く */ }
}
DATA.samples.forEach(function (s, i) { $('sample').add(new Option(s.name, i)); });
// playground/#5-race のように、開くときのサンプルを選べる
DATA.samples.forEach(function (s, i) { if ('#' + s.name === location.hash + '.abp') $('sample').value = i; });
function pick() { var s = DATA.samples[$('sample').value]; $('src').value = s.source; $('stdin').value = s.stdin; }
$('sample').onchange = pick; pick();

// 出力の画面。1 行は { c: マスの配列, el: 表示している div, err }。全角の字は 2 マスを使い、右のマスは ''
var ROWS = 30, MAXLINES = 2000;
var WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;
var lines, row, col, topRow, saved, dirty, painting = false;
function clearLines() { lines = []; row = col = topRow = 0; saved = [0, 0]; dirty = new Set(); $('out').textContent = ''; }
function clearOut() { clearLines(); $('out').className = ''; $('out').style.fontSize = ''; }
clearOut();

function lineAt(r) {
  while (lines.length <= r) { var n = { c: [], el: null, err: false }; lines.push(n); touch(n); }
  return lines[r];
}
function touch(l) { dirty.add(l); if (!painting) { painting = true; requestAnimationFrame(paint); } }
function newLine() {
  row++; col = 0; lineAt(row);
  while (lines.length > MAXLINES) { var l = lines.shift(); row--; dirty.delete(l); if (l.el) l.el.remove(); }
  topRow = Math.max(topRow, lines.length - ROWS);
}
function put(ch) {
  var l = lineAt(row), c = l.c, w = WIDE.test(ch) ? 2 : 1;
  while (c.length < col) c.push(' ');
  // 全角の字の半分に重ねて書いたら、残りの半分は空白になる
  if (c[col] === '') c[col - 1] = ' ';
  if (c[col + w] === '') c[col + w] = ' ';
  c[col] = ch; if (w === 2) c[col + 1] = '';
  col += w; touch(l);
}
function moveTo(r, c) { row = r; col = c; lineAt(r); topRow = Math.max(topRow, lines.length - ROWS); }
function paint() {
  painting = false;
  var o = $('out'), grid = o.className === 'grid';
  dirty.forEach(function (l) {
    if (!l.el) { l.el = document.createElement('div'); o.append(l.el); }
    if (l.err) l.el.className = 'err';
    l.el.textContent = '';
    var run = '';
    l.c.forEach(function (ch, i) {
      if (!grid || l.c[i + 1] !== '') { run += ch; return; }
      var w = document.createElement('i'); w.textContent = ch;
      l.el.append(run, w); run = '';
    });
    l.el.append(run);
  });
  dirty.clear();
  // せまい画面では、横にはみ出さないところまで字を小さくする
  if (grid && o.scrollWidth > o.clientWidth) {
    var px = parseFloat(getComputedStyle(o).fontSize);
    o.style.fontSize = Math.max(8, Math.floor(px * (o.clientWidth - 16) / (o.scrollWidth - 16) * 10) / 10) + 'px';
  }
  o.scrollTop = o.scrollHeight;
}
function print(text) {
  // エスケープシーケンスは actba64_jsrt.js が Cls / Locate で出すものだけ分かる
  text.split(/(\x1b\[\d*(?:;\d*)?[A-Za-z]|\x1b[78])/).forEach(function (t, i) {
    if (i % 2 === 0) {
      for (var ch of t) {
        if (ch === '\n') newLine();
        else if (ch === '\r') col = 0;
        else if (ch === '\b') col = Math.max(0, col - 1);
        else if (ch === '\t') { do put(' '); while (col % 8); }
        else if (ch >= ' ') put(ch);
      }
      return;
    }
    if ($('out').className !== 'grid') { $('out').className = 'grid'; lines.forEach(touch); }
    var end = t.slice(-1), p = t.slice(2, -1).split(';');
    if (end === 'H') moveTo(topRow + (p[0] || 1) - 1, (p[1] || 1) - 1);
    else if (end === 'J') clearLines();
    else if (end === '7') saved = [row - topRow, col];
    else if (end === '8') moveTo(topRow + saved[0], saved[1]);
  });
}
// エラーは、Locate でどこにいても、いちばん下の新しい行に赤で出す
function printErr(text) {
  row = Math.max(0, lines.length - 1);
  if (lineAt(row).c.length) newLine();
  var from = row;
  print(text);
  for (var r = from; r <= row; r++) { lines[r].err = true; touch(lines[r]); }
}
function onOut(m) { print(m.chunks.map(function (c) { return decoder.decode(c, { stream: true }); }).join('')); }
function idle(msg) {
  $('run').disabled = false; $('stop').disabled = true; $('lineBox').hidden = true; $('status').textContent = msg;
  if (runner) { runner.terminate(); runner = null; }
}

var compiler = makeWorker(DATA.compiler, 512, 64);
compiler.onerror = function (e) { $('status').textContent = '読み込みに失敗: ' + e.message; };
compiler.onmessage = function (ev) {
  var m = ev.data;
  if (m.type === 'ready') idle('準備できました');
  else if (m.type === 'out') onOut(m);
  else if (m.type === 'compiled') {
    if (!m.js) { if (m.error) printErr('コンパイラーのエラー: ' + m.error); idle('コンパイルエラー'); return; }
    startProgram(m.js, Math.round(performance.now() - t0));
  }
};
compiler.postMessage({ type: 'initCompiler', files: DATA.files });

function startProgram(js, ms) {
  $('status').textContent = 'コンパイル ' + ms + ' ms / 実行中…'; $('stop').disabled = false;
  decoder = new TextDecoder();
  runner = makeWorker(js, 128, 16);
  runner.onerror = function (e) { printErr(e.message); idle('実行エラー'); };
  runner.onmessage = function (ev) {
    var m = ev.data;
    if (m.type === 'out') onOut(m);
    else if (m.type === 'input') { $('lineBox').hidden = false; $('line').focus(); }
    else if (m.type === 'done') {
      if (m.error) printErr(m.error);
      idle('コンパイル ' + ms + ' ms / 終了コード ' + m.code);
    }
  };
  sab = LIVE ? new SharedArrayBuffer(16 + 65536) : null;
  var v = $('stdin').value.replace(/\n$/, '');
  runner.postMessage({ type: 'run', sab: sab, lines: v === '' ? [] : v.split('\n') });
}
$('run').onclick = function () {
  if ($('run').disabled) return;
  $('run').disabled = true; clearOut(); $('status').textContent = 'コンパイル中…';
  decoder = new TextDecoder(); t0 = performance.now();
  compiler.postMessage({ type: 'compile', source: $('src').value });
};
$('stop').onclick = function () { idle('停止しました'); };
$('lineBox').onsubmit = function (e) {
  e.preventDefault();
  var b = new TextEncoder().encode($('line').value).subarray(0, 65536), i32 = new Int32Array(sab, 0, 4);
  new Uint8Array(sab, 16).set(b);
  Atomics.store(i32, 1, b.length); Atomics.store(i32, 0, 1); Atomics.notify(i32, 0);
  $('line').value = ''; $('lineBox').hidden = true;
};
$('src').onkeydown = function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('run').click(); }
  else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '    '); }
};
