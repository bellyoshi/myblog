// host.js - actba64.js（ActBa64 を JavaScript にしたもの）をブラウザーで動かすための「ホスト」
//   actba64.js はファイルを Windows の API で読み書きする。その下の HOST をここで差し替え、
//   ファイルはみなメモリーの中（VFS）に置く。actba64.js より先に読み込むこと。
//   自作のブラウザー（ActBa64 のサンプル）の JavaScript でも動くよう、
//   for-in・delete・atob・TextEncoder などは使わずに書いてある。
//
//   C:\actba64\actba64.exe   … actba64.js 自身（Include と actba_lang_ja.csv はこの隣にあることにする）
//   C:\work\                 … 今いるフォルダー。ソースと、できた exe はここ

var JSRT_NORUN = true;                  // 読み込んだだけでは動かさない（compileAbp で動かす）
var JSRT_MEM = 512 * 1024 * 1024;       // メモリー（ArrayBuffer）の大きさ
var JSRT_STACK = 32 * 1024 * 1024;

var VFS = {};                           // 小文字のフルパス → Uint8Array か base64 の文字列（消したものは null）
var VFS_KEYS = [];                      // 入れたことのあるパス（フォルダーかどうかを調べる用）
var vfsOut = [];                        // 標準出力・標準エラーに書かれたバイト列
var vfsOpen = [];
var vfsNextFd = 3;
var vfsArgs = [];
var vfsExitCode = 0;

function vfsKey(p) {
  p = String(p).split('/').join('\\');
  if (!/^[A-Za-z]:\\/.test(p)) p = 'C:\\work\\' + p;
  // . と .. をたたむ
  var parts = p.split('\\'), out = [];
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === '.' || (parts[i] === '' && i > 0)) continue;
    if (parts[i] === '..') { if (out.length > 1) out.pop(); continue; }
    out.push(parts[i]);
  }
  return out.join('\\').toLowerCase();
}

function vfsHas(k) { var v = VFS[k]; return v !== undefined && v !== null; }

function vfsPut(path, bytes) {
  var k = vfsKey(path);
  if (VFS[k] === undefined) VFS_KEYS.push(k);
  VFS[k] = bytes;
}
// 中身のバイト列（base64 のまま置いたものは、ここで初めて戻す）
function vfsBytes(k) {
  var d = VFS[k];
  if (typeof d === 'string') { d = vfsB64(d); VFS[k] = d; }
  return d;
}
function vfsGet(path) { var k = vfsKey(path); return vfsHas(k) ? vfsBytes(k) : null; }

// UTF-8 にする・UTF-8 から戻す（TextEncoder がなくても動くように自分で）
function vfsUtf8(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      var d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  var u = new Uint8Array(out.length);
  for (var j = 0; j < out.length; j++) u[j] = out[j];
  return u;
}

function vfsText(bytes) {
  var s = '', i = 0, n = bytes.length;
  while (i < n) {
    var c = bytes[i];
    if (c < 0x80) { s += String.fromCharCode(c); i++; }
    else if (c >= 0xc0 && c < 0xe0 && i + 1 < n) { s += String.fromCharCode(((c & 31) << 6) | (bytes[i + 1] & 63)); i += 2; }
    else if (c >= 0xe0 && c < 0xf0 && i + 2 < n) { s += String.fromCharCode(((c & 15) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63)); i += 3; }
    else if (c >= 0xf0 && i + 3 < n) {
      var cp = ((c & 7) << 18) | ((bytes[i + 1] & 63) << 12) | ((bytes[i + 2] & 63) << 6) | (bytes[i + 3] & 63);
      cp -= 0x10000;
      s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      i += 4;
    } else { s += '?'; i++; }
  }
  return s;
}

// base64 を Uint8Array に（atob がなくても動くように自分で）
var VFS_B64 = null;
function vfsB64(s) {
  if (VFS_B64 === null) {
    VFS_B64 = [];
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    for (var k = 0; k < 256; k++) VFS_B64.push(-1);
    for (var k2 = 0; k2 < 64; k2++) VFS_B64[abc.charCodeAt(k2)] = k2;
  }
  var n = s.length;
  while (n > 0 && s.charCodeAt(n - 1) === 61) n--;      // 終わりの =
  var u = new Uint8Array((n * 3) >> 2), o = 0, acc = 0, bits = 0;
  for (var i = 0; i < n; i++) {
    acc = (acc << 6) | VFS_B64[s.charCodeAt(i)];
    bits += 6;
    if (bits >= 8) { bits -= 8; u[o++] = (acc >> bits) & 255; acc = acc & ((1 << bits) - 1); }
  }
  return u;
}

function vfsConcat(chunks, len) {
  var u = new Uint8Array(len), off = 0;
  for (var i = 0; i < chunks.length; i++) { u.set(chunks[i], off); off += chunks[i].length; }
  return u;
}

function vfsCopy(bytes) {
  var u = new Uint8Array(bytes.length);
  u.set(bytes, 0);
  return u;
}

var HOST_OVERRIDE = {
  args: function () { return vfsArgs; },
  exePath: function () { return 'C:\\actba64\\actba64.exe'; },
  cwd: function () { return 'C:\\work'; },
  write: function (fd, bytes) { vfsOut.push(vfsCopy(bytes)); },
  open: function (name, write) {
    var k = vfsKey(name), f;
    if (write) {
      f = { key: k, write: true, chunks: [], len: 0 };
    } else {
      if (!vfsHas(k)) return -1;
      f = { key: k, write: false, data: vfsBytes(k), pos: 0 };
    }
    var fd = vfsNextFd++;
    vfsOpen[fd] = f;
    return fd;
  },
  read: function (fd, buf, n) {
    var f = vfsOpen[fd];
    if (!f || f.write) return 0;
    var m = Math.min(n, f.data.length - f.pos);
    if (m <= 0) return 0;
    buf.set(f.data.subarray(f.pos, f.pos + m), 0);
    f.pos += m;
    return m;
  },
  writeFd: function (fd, buf) {
    var f = vfsOpen[fd];
    if (!f || !f.write) return 0;
    f.chunks.push(vfsCopy(buf));
    f.len += buf.length;
    return buf.length;
  },
  close: function (fd) {
    var f = vfsOpen[fd];
    if (f && f.write) {
      if (VFS[f.key] === undefined) VFS_KEYS.push(f.key);
      VFS[f.key] = vfsConcat(f.chunks, f.len);
    }
    vfsOpen[fd] = null;
  },
  size: function (fd) {
    var f = vfsOpen[fd];
    if (!f) return 0;
    return f.write ? f.len : f.data.length;
  },
  attr: function (name) {
    var k = vfsKey(name);
    if (vfsHas(k)) return 128;
    var pre = k + '\\';
    for (var i = 0; i < VFS_KEYS.length; i++) {
      if (VFS_KEYS[i].indexOf(pre) === 0 && vfsHas(VFS_KEYS[i])) return 16;
    }
    return -1;
  },
  remove: function (name) {
    var k = vfsKey(name);
    if (!vfsHas(k)) return false;
    VFS[k] = null;
    return true;
  },
  exit: function (code) { vfsExitCode = code; }
};

// Include などを VFS に入れる（include.js の ACTBA64_FILES: [相対パス, base64, 相対パス, base64, ...]）
//   base64 のまま置いておき、開くときに戻す（使わないファイルは戻さない）
function vfsLoadBundle(bundle, dir) {
  for (var i = 0; i + 1 < bundle.length; i += 2) {
    vfsPut(dir + bundle[i], bundle[i + 1]);
  }
}

// ソース（文字列）を C:\work\<name>.abp に置いてコンパイルする
//   返す値: { exitCode, output（コンパイラーの出力）, exe（Uint8Array か null）, ms }
function compileAbp(name, source) {
  var abp = 'C:\\work\\' + name + '.abp', exe = 'C:\\work\\' + name + '.exe';
  vfsPut(abp, vfsUtf8(source));
  if (vfsHas(vfsKey(exe))) VFS[vfsKey(exe)] = null;
  vfsOut = [];
  vfsOpen = [];
  vfsExitCode = 0;
  vfsArgs = [name + '.abp', '-o', name + '.exe'];
  var t0 = Date.now(), err = null;
  try { run(JSRT_MAIN); } catch (e) { err = e; }
  var len = 0;
  for (var i = 0; i < vfsOut.length; i++) len += vfsOut[i].length;
  var text = vfsText(vfsConcat(vfsOut, len));
  if (err) { text += (text ? '\n' : '') + String(err && err.message ? err.message : err); vfsExitCode = vfsExitCode || 1; }
  return { exitCode: vfsExitCode, output: text, exe: vfsGet(exe), ms: Date.now() - t0 };
}
