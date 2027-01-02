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
// 開くときの指定（# のあと）。どれも、動かすのは「実行」を押してから
//   #5-race             サンプルを選ぶ
//   #code=ソース        ソースを入れておく
//   #src=/path/a.abp    同じサイトにあるソースを読んで入れておく
//   &file=/path/a.txt   同じサイトにあるファイルを、プログラムから Open できるようにしておく（code / src といっしょに）
var userFiles = {};     // プログラムが書いたファイル。ページを閉じるまで、次の実行にも渡す
var linked = Promise.resolve();
function sameSite(url) {
  if (new URL(url, location.href).origin !== location.origin) return Promise.reject(new Error('別のサイト: ' + url));
  return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' (' + r.status + ')'); return r; });
}
(function () {
  if (!/^#(code|src)=/.test(location.hash)) return;
  try {
    location.hash.slice(1).split('&').forEach(function (kv) {
      var i = kv.indexOf('='), k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1)), base = v.split('/').pop();
      if (k === 'code') DATA.samples.unshift({ name: 'リンクのソース', source: v, stdin: '' });
      if (k === 'src') {
        var s = { name: base, source: '', stdin: '' };
        DATA.samples.unshift(s);
        linked = linked.then(function () { return sameSite(v); }).then(function (r) { return r.text(); }).then(function (t) {
          s.source = t; if ($('sample').value === '0' && $('src').value === '') pick();
        });
      }
      if (k === 'file') linked = linked.then(function () { return sameSite(v); }).then(function (r) { return r.arrayBuffer(); })
        .then(function (b) { userFiles['c:/work/' + base.toLowerCase()] = new Uint8Array(b); });
    });
  } catch (e) { /* 壊れたリンクなら、いつものサンプルで開く */ }
})();
DATA.samples.forEach(function (s, i) { $('sample').add(new Option(s.name, i)); });
DATA.samples.forEach(function (s, i) { if ('#' + s.name === location.hash + '.abp') $('sample').value = i; });
// 今のソース。名前 → 中身。main.abp をコンパイルし、ほかは #include で読む
var sources = {}, shown = 'main.abp';
function listFiles() {
  $('file').textContent = '';
  Object.keys(sources).forEach(function (f) { $('file').add(new Option(fileName(f), f)); });
  $('file').hidden = Object.keys(sources).length < 2;
}
function showFile(f) { shown = f; $('file').value = f; $('src').value = sources[f]; $('src').scrollTop = 0; }
function pick() {
  var s = DATA.samples[$('sample').value];
  sources = Object.assign({ 'main.abp': s.source }, s.files);
  infos = Object.assign({}, s.infos); picked = $('sample').value;
  listFiles(); showFile('main.abp'); $('stdin').value = s.stdin; mark();
}
$('file').onchange = function () { sources[shown] = $('src').value; showFile($('file').value); };
$('add').onclick = function () {
  var f = (prompt('足すファイルの名前（#include "名前" で読みます）', 'sub.sbp') || '').trim();
  if (f === '') return;
  if (/[\\\/:*?"<>|]/.test(f)) { alert('ファイルの名前に使えない文字があります: ' + f); return; }
  sources[shown] = $('src').value;
  // Windows と同じく、大文字と小文字だけが違う名前は同じファイル
  var same = Object.keys(sources).find(function (k) { return k.toLowerCase() === f.toLowerCase(); });
  if (!same) sources[same = f] = '';
  listFiles(); showFile(same); $('src').focus();
};
$('sample').onchange = function () {
  if (DATA.samples[picked].mine && edited() && !confirm(LOSE)) { $('sample').value = picked; return; }
  pick();
};

// ---- 手元のファイル（files.js） ----
// 開いたプログラムは、サンプルの一覧に足して選ぶ。{ mine: true, infos: 名前 → 文字コードと改行 }
var infos, picked, clean, LOSE = '保存していない変更があります。消してもよいですか？';
function mark() { clean = Object.assign({}, sources); }   // 最後に開いたか保存した中身
function edited() { sources[shown] = $('src').value; return Object.keys(sources).some(function (k) { return clean[k] === undefined || lf(sources[k]) !== lf(clean[k]); }); }
function lf(s) { return s.replace(/\r\n?/g, '\n'); }   // 入力欄を通ると改行が LF になる。それだけなら変更とみなさない
// ファイル f の今の中身を、保存ずみとして覚える。一覧で選びなおしても残す
function keepFile(f) {
  var s = DATA.samples[picked];
  clean[f] = sources[f];
  if (!s.mine) return;
  if (f === 'main.abp') s.source = sources[f]; else s.files[f] = sources[f];
  s.infos[f] = infos[f];
}
// main.abp は、開いたファイルやサンプルの名前で見せる
function fileName(f) {
  var s = DATA.samples[$('sample').value];
  return f === 'main.abp' && /\.\w+$/.test(s.name) ? s.name : f;
}
function sameName(names, f) { return names.find(function (k) { return k.toLowerCase() === f.toLowerCase(); }); }
function includesOf(text) { return Array.from(text.matchAll(/^[ \t]*#include[ \t]+"([^"]+)"/gim), function (m) { return m[1]; }); }
// #include で読むのに、まだ無いファイル
function missing() {
  var have = Object.keys(sources).concat(Object.keys(DATA.files).map(function (k) { return k.replace(/^Include\//, ''); }), Object.keys(DATA.files).map(function (k) { return k.split('/').pop(); }));
  var need = [];
  Object.keys(sources).forEach(function (k) {
    includesOf(sources[k]).forEach(function (f) { if (!sameName(have, f.replace(/\\/g, '/')) && !sameName(need, f)) need.push(f); });
  });
  return need;
}
// 開いた中で、最初に動かすもの。ほかから #include されていない .abp / .bas
function findMain(list) {
  var inc = [].concat.apply([], list.map(function (f) { return includesOf(f.text); }));
  var progs = list.filter(function (f) { return !/\.sbp$/i.test(f.name); });
  return progs.find(function (f) { return !sameName(inc, f.name); }) || progs[0];
}
function openFiles(list) {
  var main = findMain(list), rest = list.filter(function (f) { return f !== main; }), show = 'main.abp';
  if (rest.some(function (f) { return f.name.toLowerCase() === 'main.abp'; })) throw new Error('main.abp は、ほかのプログラムといっしょには開けません');
  if (edited() && (main || rest.some(function (f) { return sameName(Object.keys(sources), f.name); })) && !confirm(LOSE)) return;
  if (main) {
    var s = { name: main.name, source: main.text, files: {}, infos: { 'main.abp': main }, stdin: '', mine: true };
    rest.forEach(function (f) { s.files[f.name] = f.text; s.infos[f.name] = f; });
    var at = DATA.samples.findIndex(function (o) { return o.mine && o.name === s.name; });
    if (at < 0) { at = DATA.samples.push(s) - 1; $('sample').add(new Option(s.name, at)); } else DATA.samples[at] = s;
    $('sample').value = at; pick();
  } else {
    // .sbp だけなら、今のプログラムに足す
    rest.forEach(function (f) { show = sameName(Object.keys(sources), f.name) || f.name; sources[show] = f.text; infos[show] = f; keepFile(show); });
    listFiles(); showFile(show);
  }
  var need = missing(), first = main || rest[0];
  $('status').textContent = first.name + (list.length > 1 ? ' など ' + list.length + ' 個を' : ' を') + '開きました（' + first.enc + '）' +
    (need.length ? '。見当たらない #include: ' + need.join(', ') : '');
}
// 空のプログラムを一覧に足して選ぶ。まだ保存していない空のものが一覧にあれば、それを使う
$('new').onclick = function () {
  if (edited() && !confirm(LOSE)) return;
  var at = DATA.samples.findIndex(function (o) { return o.blank && o.source === '' && Object.keys(o.files).length === 0; });
  if (at < 0) {
    var n = 1, name = 'new.abp';
    while (sameName(DATA.samples.map(function (o) { return o.name; }), name)) name = 'new' + ++n + '.abp';
    at = DATA.samples.push({ name: name, source: '', files: {}, infos: {}, stdin: '', mine: true, blank: true }) - 1;
    $('sample').add(new Option(name, at));
  }
  $('sample').value = at; pick();
  if ($('stop').disabled) clearOut();   // 動いている間は、出力を残す
  $('src').focus();
};
function saveFile() {
  sources[shown] = $('src').value;
  $('status').textContent = FILES.save(fileName(shown), sources[shown], infos[shown]);
  keepFile(shown);
}
pick();
FILES.setup({ openButton: $('open'), saveButton: $('save'), input: $('openFile'), open: openFiles, save: saveFile, status: function (t) { $('status').textContent = t; } });

// 出力の画面。1 行は { c: マスの配列, a: マスの色, el: 表示している div, err }。全角の字は 2 マスを使い、右のマスは ''
var ROWS = 30, MAXLINES = 2000;
var WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;
var lines, row, col, topRow, saved, dirty, painting = false;
function clearLines() { lines = []; row = col = topRow = 0; saved = [0, 0]; dirty = new Set(); $('out').textContent = ''; }
var attr = 7;            // 今の色。下の 4 ビットが文字、次の 4 ビットが背景（Windows と同じ）
var COLORS = ['#0c0c0c', '#3b6fe0', '#13a10e', '#3a96dd', '#c50f1f', '#a83ab8', '#c19c00', '#ccc',
  '#767676', '#3b78ff', '#16c60c', '#61d6d6', '#e74856', '#d040c0', '#f9f1a5', '#fff'];
function clearOut() { clearLines(); attr = 7; $('out').className = ''; $('out').style.fontSize = ''; }
clearOut();

function lineAt(r) {
  while (lines.length <= r) { var n = { c: [], a: [], el: null, err: false }; lines.push(n); touch(n); }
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
  while (c.length < col) { l.a[c.length] = 7; c.push(' '); }
  // 全角の字の半分に重ねて書いたら、残りの半分は空白になる
  if (c[col] === '') c[col - 1] = ' ';
  if (c[col + w] === '') c[col + w] = ' ';
  c[col] = ch; l.a[col] = attr; if (w === 2) { c[col + 1] = ''; l.a[col + 1] = attr; }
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
    var run = '', to = l.el, now = 7;
    l.c.forEach(function (ch, i) {
      if (ch !== '' && l.a[i] !== now) {
        to.append(run); run = ''; now = l.a[i]; to = l.el;
        if (now !== 7) {
          to = document.createElement('span'); l.el.append(to);
          to.style.color = COLORS[now & 15];
          if (now >> 4) to.style.background = COLORS[now >> 4];
        }
      }
      if (!grid || l.c[i + 1] !== '') { run += ch; return; }
      var w = document.createElement('i'); w.textContent = ch;
      to.append(run, w); run = '';
    });
    to.append(run);
  });
  dirty.clear();
  // せまい画面では、横にはみ出さないところまで字を小さくする
  if (grid && o.scrollWidth > o.clientWidth) {
    var px = parseFloat(getComputedStyle(o).fontSize);
    o.style.fontSize = Math.max(8, Math.floor(px * (o.clientWidth - 16) / (o.scrollWidth - 16) * 10) / 10) + 'px';
  }
  o.scrollTop = o.scrollHeight;
}
function setColor(ps) {
  ps.forEach(function (p) {
    // エスケープシーケンスの色は 1 = 赤、4 = 青。Windows は逆
    var n = +p, c = [0, 4, 2, 6, 1, 5, 3, 7][n % 10], t = n - n % 10;
    if (n === 0) attr = 7;
    else if (t === 30 || t === 90) attr = (attr & 0xf0) | c | (t === 90 ? 8 : 0);
    else if (t === 40 || t === 100) attr = (attr & 15) | ((c | (t === 100 ? 8 : 0)) << 4);
  });
}
function print(text) {
  // エスケープシーケンスは actba64_jsrt.js が Cls / Locate と文字の色で出すものだけ分かる
  text.split(/(\x1b\[[\d;]*[A-Za-z]|\x1b[78])/).forEach(function (t, i) {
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
    if (t.slice(-1) === 'm') { setColor(t.slice(2, -1).split(';')); return; }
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
  var from = row; attr = 7;
  print(text);
  for (var r = from; r <= row; r++) { lines[r].err = true; touch(lines[r]); }
}
function onOut(m) { print(m.chunks.map(function (c) { return decoder.decode(c, { stream: true }); }).join('')); }
var turn = 0;            // 実行が終わるたびに 1 増える
function idle(msg) {
  turn++;
  $('run').disabled = false; $('stop').disabled = true; $('lineBox').hidden = $('keyBox').hidden = true; $('status').textContent = msg;
  if (runner) { runner.terminate(); runner = null; }
  closeWindow();
}

var compiler = makeWorker(DATA.compiler, 512, 64);
compiler.onerror = function (e) { $('status').textContent = '読み込みに失敗: ' + e.message; };
compiler.onmessage = function (ev) {
  var m = ev.data;
  if (m.type === 'ready') linked.then(function () { idle('準備できました'); }, function (e) { idle('リンクのソースを読めませんでした: ' + e.message); });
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
  js = decoder.decode(js);
  if (/"CreateWindowEx[AW]"/.test(js)) {
    var s = DATA.samples[$('sample').value], now = turn;
    loadAssets(s, function (assets) {
      if (now !== turn) return;   // 読んでいる間に停止した
      if (assets) startWindow(js, ms, s, assets); else { printErr('画像を読み込めませんでした: ' + s.assets); idle('実行エラー'); }
    });
    return;
  }
  runner = makeWorker(js, 128, 16);
  runner.onerror = function (e) { printErr(e.message); idle('実行エラー'); };
  runner.onmessage = function (ev) {
    var m = ev.data;
    if (m.type === 'out') onOut(m);
    else if (m.type === 'input') { $('lineBox').hidden = false; $('line').focus(); }
    else if (m.type === 'key') wantKey();
    else if (m.type === 'file') { if (m.data) userFiles[m.key] = m.data; else delete userFiles[m.key]; }
    else if (m.type === 'done') {
      if (m.error) printErr(m.error);
      idle('コンパイル ' + ms + ' ms / 終了コード ' + m.code);
    }
  };
  sab = LIVE ? new SharedArrayBuffer(16 + 65536) : null;
  var v = $('stdin').value.replace(/\n$/, '');
  runner.postMessage({ type: 'run', sab: sab, lines: v === '' ? [] : v.split('\n'), files: userFiles });
  keyQueue = []; keyWanted = keyUsed = false;
}

// ---- 窓のプログラム（webgui の部品を使う） ----
// Worker からは canvas に描けないので、iframe の中で動かす。sandbox で別の生まれ（オリジン）にして、
// プログラムがこのページに触れないようにする。Chrome や Edge では別のプロセスになり、無限ループでも「停止」できる。
// iframe からは localStorage が使えないので、ファイルはこのページが預かる
var frame = null, frameMs = 0, STORE = 'playground/';
// iframe の中で、webgui/host.js のすぐ後に動く
function frameSetup(name, files, assets) {
  function tell(m) { parent.postMessage(m, '*'); }
  GUI.name = name; GUI.files = assets;
  GUI.store = {
    get: function (k) { return Object.prototype.hasOwnProperty.call(files, k) ? files[k] : null; },
    set: function (k, s) { files[k] = s; tell({ type: 'save', key: k, data: s }); },
    remove: function (k) { delete files[k]; tell({ type: 'save', key: k, data: null }); }
  };
  GUI.notice = function (s) { tell({ type: 'notice', text: s }); };
  GUI.write = function (bytes) { tell({ type: 'out', chunks: [bytes.slice()] }); };
  GUI.error = function (e) { tell({ type: 'done', code: -1, error: String(e && e.message || e) }); };
  GUI.quit = function (code) { tell({ type: 'done', code: code, error: null }); };
}
// プログラムに渡すファイル。前に書いた記録と、リンクの &file= で読んだもの
function filesFor(name) {
  var dir = 'actba64/' + name + '/', files = {};
  Object.keys(userFiles).forEach(function (k) {
    var s = ''; userFiles[k].forEach(function (b) { s += String.fromCharCode(b); });
    files[dir + k.replace(/^c:\/work\//, 'c:/app/')] = JSON.stringify({ time: Date.now(), data: s });
  });
  try {
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf(STORE + dir) === 0) files[k.slice(STORE.length)] = localStorage.getItem(k);
    });
  } catch (e) { /* 使えないブラウザーでは、記録なしで始める */ }
  return files;
}
// サンプルが使う画像など（assets-*.js）。初めて実行するときに読む
function loadAssets(s, done) {
  if (!s.assets) { done({}); return; }
  if (DATA.assets[s.assets]) { done(DATA.assets[s.assets]); return; }
  var tag = document.createElement('script');
  tag.onload = tag.onerror = function () { tag.remove(); done(DATA.assets[s.assets]); };
  tag.src = s.assets;
  document.head.append(tag);
}
function startWindow(js, ms, s0, assets) {
  // 開いたプログラムの記録は、同じ名前のサンプルと分ける
  var name = (s0.mine ? 'file-' : '') + s0.name.replace(/^\d+-|\.abp$/g, ''), g = DATA.gui;
  // HTML の中に置くので、スクリプトの終わりやコメントに見える並びを崩す（webgui/build.mjs と同じ）
  var scripts = [g['host.js'], '(' + frameSetup + ')(' + JSON.stringify(name) + ',' + JSON.stringify(filesFor(name)) + ',' + JSON.stringify(assets) + ');',
    js, g['gdi.js'], g['window.js'], 'GUI.start();'].map(function (s) {
    return '<script>\n' + s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--') + '\n</' + 'script>';
  }).join('\n');
  frameMs = ms;
  frame = document.createElement('iframe');
  frame.id = 'win'; frame.title = '窓'; frame.setAttribute('sandbox', 'allow-scripts');
  frame.srcdoc = g['page.html'].replace('@TITLE@', '').replace('@SCRIPTS@', function () { return scripts; });
  frame.onload = function () { if (frame) frame.focus(); };
  document.querySelector('main').classList.add('win'); $('big').hidden = false;
  $('out').before(frame);
}
function closeWindow() {
  if (!frame) return;
  frame.remove(); frame = null;
  document.querySelector('main').classList.remove('win'); $('big').hidden = true;
}
function keep(key, data) {
  try {
    if (data === null) localStorage.removeItem(STORE + key); else localStorage.setItem(STORE + key, data);
  } catch (e) { $('status').textContent = 'このブラウザーには記録を残せません。停止すると、記録は消えます。'; }
}
window.addEventListener('message', function (ev) {
  var m = ev.data;
  if (!frame || ev.source !== frame.contentWindow) return;
  if (m.type === 'out') onOut(m);
  else if (m.type === 'notice') $('status').textContent = m.text;
  else if (m.type === 'save' && m.key.indexOf('actba64/') === 0) keep(m.key, m.data);
  else if (m.type === 'done') {
    if (m.error) printErr(m.error);
    idle('コンパイル ' + frameMs + ' ms / 終了コード ' + m.code);
  }
});
$('big').onclick = function () {
  var on = document.querySelector('main').classList.toggle('big');
  $('big').textContent = on ? '元の大きさ' : '窓を大きく'; $('big').setAttribute('aria-pressed', on);
  if (frame) frame.focus();
};

// _getch。押したキーをためておき、プログラムが待っているときに 1 つずつ渡す
var keyQueue = [], keyWanted = false, keyUsed = false;
var KEYS = { Enter: [13], Escape: [27], Backspace: [8], Tab: [9], ArrowUp: [224, 72], ArrowDown: [224, 80], ArrowLeft: [224, 75], ArrowRight: [224, 77] };
function wantKey() {
  keyWanted = true;
  if (!keyUsed) {
    keyUsed = true; $('out').focus();
    $('keyBox').hidden = !matchMedia('(pointer: coarse)').matches;   // タッチの画面では、文字の欄からキーを受け取る
  }
  sendKey();
}
function sendKey() {
  if (!keyWanted || keyQueue.length === 0) return;
  keyWanted = false;
  var i32 = new Int32Array(sab, 0, 4);
  Atomics.store(i32, 1, keyQueue.shift()); Atomics.store(i32, 0, 1); Atomics.notify(i32, 0);
}
function pushKeys(codes) { codes.forEach(function (c) { if (c < 128 || c === 224 || codes[0] === 224) keyQueue.push(c); }); sendKey(); }
document.addEventListener('keydown', function (e) {
  if (!runner || !keyUsed || e.ctrlKey || e.metaKey || e.altKey || /^(TEXTAREA|INPUT|SELECT|BUTTON|A)$/.test(e.target.tagName)) return;
  var k = e.key.length === 1 ? [e.key.charCodeAt(0)] : KEYS[e.key];
  if (k) { e.preventDefault(); pushKeys(k); }
});
$('key').oninput = function () { pushKeys($('key').value.split('').map(function (c) { return c.charCodeAt(0); })); $('key').value = ''; };
$('run').onclick = function () {
  if ($('run').disabled) return;
  $('run').disabled = true; clearOut(); $('status').textContent = 'コンパイル中…';
  decoder = new TextDecoder(); t0 = performance.now();
  sources[shown] = $('src').value;
  compiler.postMessage({ type: 'compile', files: sources });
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
