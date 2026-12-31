// 手元のファイルを開く・保存する。playground と playground-n88 の両方のページが使う
'use strict';
var FILES = (function () {
var MAX = 8 * 1048576;

// ---- 文字コード ----
// UTF-8 として正しければ UTF-8、そうでなければ Shift_JIS（昔の ActiveBasic のソース）とみなす
function decode(bytes) {
  var bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, enc = 'UTF-8', s;
  if (bytes.indexOf(0) >= 0) throw new Error('プログラムのファイルではないようです');
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch (e) {
    try { s = new TextDecoder('shift_jis', { fatal: true }).decode(bytes); enc = 'Shift_JIS'; }
    catch (e2) { throw new Error('文字コードが UTF-8 でも Shift_JIS でもありません'); }
  }
  // 改行は、1 つでも CR LF があれば CR LF で保存する
  return { text: s.replace(/\r\n?/g, '\n'), enc: enc, bom: bom, crlf: s.indexOf('\r\n') >= 0 || s.indexOf('\n') < 0 };
}
// ブラウザーは Shift_JIS で書けないので、読むほうを全部の番号で試して、逆引きの表を作る
var table = null;
function sjisTable() {
  if (table) return table;
  var dec = new TextDecoder('shift_jis'), hi, lo, c;
  table = new Map();
  function add(ch, code) { if (ch.length === 1 && ch !== '\ufffd' && !table.has(ch)) table.set(ch, code); }
  for (c = 0; c < 0x80; c++) add(String.fromCharCode(c), c);
  for (c = 0xa1; c < 0xe0; c++) add(dec.decode(new Uint8Array([c])), c);
  for (hi = 0x81; hi < 0xfd; hi++) {
    if (hi >= 0xa0 && hi < 0xe0 || hi === 0xed || hi === 0xee) continue;   // ED・EE は重複の字。Windows は FA〜FC のほうで書く
    for (lo = 0x40; lo < 0xfd; lo++) if (lo !== 0x7f) add(dec.decode(new Uint8Array([hi, lo])), hi << 8 | lo);
  }
  // 見た目が同じで番号の違う字（Mac などで打つと入る）
  [['\u301c', 0x8160], ['\u2016', 0x8161], ['\u2212', 0x817c], ['\u2014', 0x815c], ['\u00a5', 0x5c]].forEach(function (p) { add(p[0], p[1]); });
  return table;
}
// Shift_JIS に無い字があれば null
function toSjis(s) {
  var t = sjisTable(), out = [];
  for (var i = 0; i < s.length; i++) {
    var c = t.get(s[i]);
    if (c === undefined) return null;
    if (c > 255) out.push(c >> 8);
    out.push(c & 255);
  }
  return new Uint8Array(out);
}
// info は decode が返したもの。無ければ UTF-8・CR LF。{ bytes, enc } を返す
function encode(text, info) {
  info = info || { enc: 'UTF-8', bom: false, crlf: true };
  if (info.crlf) text = text.replace(/\r?\n/g, '\r\n');
  var b = info.enc === 'Shift_JIS' ? toSjis(text) : null;
  if (b) return { bytes: b, enc: 'Shift_JIS' };
  return { bytes: new TextEncoder().encode((info.bom ? '\ufeff' : '') + text), enc: 'UTF-8' };
}

// ---- 開く ----
// 選んだファイルを全部読む。[{ name, text, enc, bom, crlf }]
function readAll(list) {
  return Promise.all(Array.from(list).map(function (f) {
    if (f.size > MAX) return Promise.reject(new Error(f.name + ': 大きすぎます'));
    return f.arrayBuffer().then(function (b) {
      try { return Object.assign({ name: f.name }, decode(new Uint8Array(b))); }
      catch (e) { throw new Error(f.name + ': ' + e.message); }
    }, function () { throw new Error(f.name + ': 読めませんでした'); });
  }));
}
// ボタンと、ページへのドロップと、Ctrl+S をつなぐ
function setup(o) {
  function open(list) {
    if (list.length) readAll(list).then(o.open).catch(function (e) { o.status('開けませんでした。' + e.message); });
  }
  // スマホでは、知らない拡張子を並べると何も選べなくなることがある
  if (matchMedia('(pointer: coarse)').matches) o.input.removeAttribute('accept');
  o.openButton.onclick = function () { o.input.click(); };
  o.input.onchange = function () { var l = Array.from(o.input.files); o.input.value = ''; open(l); };
  o.saveButton.onclick = o.save;
  document.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  document.addEventListener('drop', function (e) { if (hasFiles(e)) { e.preventDefault(); open(e.dataTransfer.files); } });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); o.save(); }
  });
}
function hasFiles(e) { return e.dataTransfer && Array.from(e.dataTransfer.types).indexOf('Files') >= 0; }

// ---- 保存 ----
// ダウンロードとして保存する。結果の説明を返す
function save(name, text, info) {
  var r = encode(text, info), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([r.bytes], { type: 'application/octet-stream' }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  return name + ' を保存しました（' + r.enc + '）' + (info && info.enc !== r.enc ? '。Shift_JIS に無い字があるので、UTF-8 にしました' : '');
}

return { decode: decode, encode: encode, setup: setup, save: save };
})();
