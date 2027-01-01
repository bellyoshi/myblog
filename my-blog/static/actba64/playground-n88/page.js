// N88 プレイグラウンドのページの動き。DATA は data.js にある（build.mjs が作る）
'use strict';
var $ = function (id) { return document.getElementById(id); };
var LIVE = self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined';   // 実行中にキーを打てるか
var RING = 256;                          // run.js と合わせる
var runner = null, keys = null, t0 = 0, note = '', ctx = $('screen').getContext('2d');

function makeWorker(parts, mem, stack) {
  var head = 'var JSRT_MEM=' + mem * 1048576 + ',JSRT_STACK=' + stack * 1048576 + ';\n';
  var url = URL.createObjectURL(new Blob([head].concat(parts), { type: 'text/javascript' }));
  var w = new Worker(url);
  setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  return w;
}
function showErr(s) { $('err').hidden = false; $('err').textContent += s.replace(/\r/g, ''); }
function clear() { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 640, 480); $('caret').hidden = true; $('err').hidden = true; $('err').textContent = ''; }
function idle(msg) {
  $('run').disabled = false; $('stop').disabled = true; $('caret').hidden = true; $('status').textContent = msg;
  if (runner) { runner.terminate(); runner = null; }
  keys = null;
}

// ---- ソース ----
//   #3-graph     サンプルを選ぶ
//   #code=ソース  ソースを入れておく（&mode=ab2 で ActiveBasic 2.62）。「実行」を押すまで動かない
$('linesBox').hidden = LIVE;
(function () {
  var m = /^#code=([^&]*)(&mode=ab2)?$/.exec(location.hash);
  if (m) try { DATA.samples.unshift({ name: 'リンクのソース', source: decodeURIComponent(m[1]), mode: m[2] ? '-pAB2' : '-pN88', lines: '' }); } catch (e) { /* 壊れたリンク */ }
})();
DATA.samples.forEach(function (s, i) { $('sample').add(new Option(s.name, i)); if ('#' + s.name === location.hash) $('sample').value = i; });
function pick() { var s = DATA.samples[$('sample').value]; $('src').value = s.source; $('src').scrollTop = 0; $('mode').value = s.mode; $('lines').value = s.lines; picked = $('sample').value; clean = $('src').value; }
$('sample').onchange = function () {
  if (DATA.samples[picked].mine && $('src').value !== clean && !confirm(LOSE)) { $('sample').value = picked; return; }
  pick();
};

// ---- 手元のファイル（../playground/files.js） ----
// 開いたプログラムは、サンプルの一覧に足して選ぶ。{ mine: true, info: 文字コードと改行 }
var picked, clean, LOSE = '保存していない変更があります。消してもよいですか？';
// 行番号で始まれば N88-BASIC、# の命令や Dim ... As があれば ActiveBasic。分からなければ今のまま
function guessMode(text) {
  var first = text.split('\n').find(function (l) { return !/^\s*('|$)/.test(l); }) || '';
  if (/^\s*\d/.test(first)) return '-pN88';
  return /^\s*(#\w+|Dim\s.*\sAs\s)/im.test(text) ? '-pAB2' : $('mode').value;
}
function openFiles(list) {
  if (list.length > 1) throw new Error('このページで開けるのは、1 度に 1 つだけです');
  if ($('src').value !== clean && !confirm(LOSE)) return;
  var f = list[0], s = { name: f.name, source: f.text, mode: guessMode(f.text), lines: '', info: f, mine: true };
  var at = DATA.samples.findIndex(function (o) { return o.mine && o.name === s.name; });
  if (at < 0) { at = DATA.samples.push(s) - 1; $('sample').add(new Option(s.name, at)); } else DATA.samples[at] = s;
  $('sample').value = at; pick();
  $('status').textContent = f.name + ' を開きました（' + f.enc + '）';
}
// 新規で作ったものの拡張子を、ソースの種類に合わせる
function nameBlank(at) {
  var s = DATA.samples[at];
  s.name = s.name.replace(/\.\w+$/, '') + ($('mode').value === '-pAB2' ? '.abp' : '.bas');
  $('sample').options[at].textContent = s.name;
}
// 空のプログラムを一覧に足して選ぶ。ソースの種類は今のまま。まだ保存していない空のものが一覧にあれば、それを使う
$('new').onclick = function () {
  if ($('src').value !== clean && !confirm(LOSE)) return;
  var at = DATA.samples.findIndex(function (o) { return o.blank && o.source === ''; });
  if (at < 0) {
    var n = 1, name = 'new', used = DATA.samples.map(function (o) { return o.name.replace(/\.\w+$/, '').toLowerCase(); });
    while (used.indexOf(name) >= 0) name = 'new' + ++n;
    at = DATA.samples.push({ name: name, source: '', lines: '', mine: true, blank: true }) - 1;
    $('sample').add(new Option(name, at));
  }
  DATA.samples[at].mode = $('mode').value; nameBlank(at);
  $('sample').value = at; pick();
  if ($('stop').disabled) clear();   // 動いている間は、画面を残す
  $('src').focus();
};
function saveFile() {
  var s = DATA.samples[picked], ab2 = $('mode').value === '-pAB2';
  if (s.blank) nameBlank(picked);
  $('status').textContent = FILES.save(s.mine ? s.name : (/^\d/.test(s.name) ? s.name : 'main') + (ab2 ? '.abp' : '.bas'), $('src').value, s.info);
  clean = $('src').value;
  if (s.mine) { s.source = clean; s.mode = $('mode').value; }
}
pick();
FILES.setup({ openButton: $('open'), saveButton: $('save'), input: $('openFile'), open: openFiles, save: saveFile, status: function (t) { $('status').textContent = t; } });

// ---- コンパイル ----
var compiler = makeWorker([DATA.worker, DATA.compiler], 512, 64), out = null;
compiler.onerror = function (e) { $('status').textContent = '読み込みに失敗: ' + e.message; };
compiler.onmessage = function (ev) {
  var m = ev.data;
  if (m.type === 'ready') idle('準備できました');
  else if (m.type === 'out') m.chunks.forEach(function (c) { note += out.decode(c, { stream: true }); });
  else if (m.type === 'compiled') {
    // 警告だけなら出して、そのまま動かす
    if (note.trim() !== '') showErr(note);
    if (!m.js) { if (m.error) showErr('コンパイラーのエラー: ' + m.error); idle('コンパイルエラー'); return; }
    startProgram(m.js, Math.round(performance.now() - t0));
  }
};
compiler.postMessage({ type: 'initCompiler', files: DATA.files });

$('run').onclick = function () {
  if ($('run').disabled) return;
  $('run').disabled = true; clear(); $('status').textContent = 'コンパイル中…';
  note = ''; out = new TextDecoder(); t0 = performance.now();
  compiler.postMessage({ type: 'compile', files: { 'main.abp': $('src').value }, options: [$('mode').value] });
};
$('stop').onclick = function () { idle('停止しました'); };

// ---- 実行 ----
function startProgram(js, ms) {
  $('status').textContent = '実行中…'; $('stop').disabled = false;
  var w = runner = makeWorker([DATA.worker, js, '\n', DATA.screen, DATA.run], 256, 16);
  w.onerror = function (e) { showErr(e.message); idle('実行エラー'); };
  w.onmessage = function (ev) {
    var m = ev.data;
    if (w !== runner) return;
    if (m.type === 'frame') ctx.putImageData(new ImageData(new Uint8ClampedArray(m.px.buffer), 640, 480), 0, 0);
    else if (m.type === 'caret') {
      $('caret').hidden = !m.at;
      if (m.at) { $('caret').style.left = m.at[0] / 6.4 + '%'; $('caret').style.top = m.at[1] / 4.8 + '%'; }
    }
    else if (m.type === 'beep') beep(m.hz, m.ms);
    else if (m.type === 'done') { if (m.error) showErr(m.error); idle(m.error ? '実行エラー' : '終わりました（コンパイル ' + ms + ' ms）'); }
  };
  keys = LIVE ? new Int32Array(new SharedArrayBuffer(4 * (4 + 2 * RING))) : null;
  var v = $('lines').value.replace(/\n$/, '');
  w.postMessage({ type: 'run', lines: v === '' ? [] : v.split('\n'), keys: keys && keys.buffer });
  $('keys').value = ''; $('keys').focus();
}
var audio = null;
function beep(hz, ms) {
  audio = audio || new AudioContext();
  var o = audio.createOscillator(), g = audio.createGain();
  o.type = 'square'; o.frequency.value = Math.min(20000, Math.max(37, hz)); g.gain.value = 0.05;
  o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + Math.min(ms, 10000) / 1000);
}

// ---- キー ----
var KEYDOWN = 0x100, CHAR = 0x102;
function push(msg, v) {
  if (!keys) return;
  var n = Atomics.load(keys, 0), at = 4 + (n % RING) * 2;
  if (n - Atomics.load(keys, 1) >= RING) return;   // 読まれないまま一杯なら捨てる
  keys[at] = msg; keys[at + 1] = v;
  Atomics.store(keys, 0, n + 1); Atomics.notify(keys, 0);
}
function pushText(s, down) {
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i) === 10 ? 13 : s.charCodeAt(i);
    if (down && c < 128) push(KEYDOWN, String.fromCharCode(c).toUpperCase().charCodeAt(0));
    push(CHAR, c);
  }
}
var K = $('keys'), unknown = false;
K.addEventListener('keydown', function (e) {
  if (e.ctrlKey && e.key === 'Enter') return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || /^F\d+$/.test(e.key)) return;   // ブラウザーの操作に任せる
  unknown = e.keyCode === 229 || e.isComposing;   // 日本語入力や、タッチの画面のキーボード。字は input で受け取る
  if (unknown || !keys) return;
  push(KEYDOWN, e.keyCode);
  if (e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Escape') { push(CHAR, e.keyCode); e.preventDefault(); }
  else if (/^(Arrow|Page|Home|End)/.test(e.key)) e.preventDefault();
});
function flushText(down) { var s = K.value; K.value = ''; pushText(s, down); }
K.addEventListener('input', function (e) {
  if (e.isComposing) return;
  if (e.inputType === 'deleteContentBackward') { push(KEYDOWN, 8); push(CHAR, 8); }
  flushText(unknown);
});
K.addEventListener('compositionend', function () { flushText(false); });

document.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('run').click(); }
});
$('src').addEventListener('keydown', function (e) {
  if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '    '); }
});
