// host.js - actba64.js（ActBa64 を JavaScript にしたもの）をブラウザーで動かすための「ホスト」
//   actba64.js はファイルを Windows の API で読み書きする。その下の HOST をここで差し替え、
//   ファイルはみなメモリーの中（VFS）に置く。actba64.js より先に読み込むこと。
//
//   C:\actba64\actba64.exe   … actba64.js 自身（Include と actba_lang_ja.csv はこの隣にあることにする）
//   C:\work\                 … 今いるフォルダー。ソースと、できた exe はここ

var JSRT_NORUN = true;                  // 読み込んだだけでは動かさない（compileAbp で動かす）
var JSRT_MEM = 512 * 1024 * 1024;       // メモリー（ArrayBuffer）の大きさ
var JSRT_STACK = 32 * 1024 * 1024;

var VFS = {};                           // 小文字のフルパス → Uint8Array
var vfsOut = [];                        // 標準出力・標準エラーに書かれたバイト列
var vfsOpen = {};
var vfsNextFd = 3;
var vfsArgs = [];
var vfsExitCode = 0;

function vfsKey(p) {
  p = String(p).replace(/\//g, '\\');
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

function vfsPut(path, bytes) { VFS[vfsKey(path)] = bytes; }
function vfsGet(path) { var k = vfsKey(path); return Object.prototype.hasOwnProperty.call(VFS, k) ? VFS[k] : null; }

function vfsUtf8(s) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
  var b = unescape(encodeURIComponent(s)), u = new Uint8Array(b.length);
  for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

function vfsText(bytes) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  var s = '';
  for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
}

function vfsConcat(chunks, len) {
  var u = new Uint8Array(len), off = 0;
  for (var i = 0; i < chunks.length; i++) { u.set(chunks[i], off); off += chunks[i].length; }
  return u;
}

var HOST_OVERRIDE = {
  args: function () { return vfsArgs; },
  exePath: function () { return 'C:\\actba64\\actba64.exe'; },
  cwd: function () { return 'C:\\work'; },
  write: function (fd, bytes) { vfsOut.push(new Uint8Array(bytes)); },
  open: function (name, write) {
    var k = vfsKey(name), f;
    if (write) {
      f = { key: k, write: true, chunks: [], len: 0 };
    } else {
      if (!Object.prototype.hasOwnProperty.call(VFS, k)) return -1;
      f = { key: k, write: false, data: VFS[k], pos: 0 };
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
    buf.set(f.data.subarray(f.pos, f.pos + m));
    f.pos += m;
    return m;
  },
  writeFd: function (fd, buf) {
    var f = vfsOpen[fd];
    if (!f || !f.write) return 0;
    f.chunks.push(new Uint8Array(buf));
    f.len += buf.length;
    return buf.length;
  },
  close: function (fd) {
    var f = vfsOpen[fd];
    if (f && f.write) VFS[f.key] = vfsConcat(f.chunks, f.len);
    vfsOpen[fd] = null;
  },
  size: function (fd) {
    var f = vfsOpen[fd];
    if (!f) return 0;
    return f.write ? f.len : f.data.length;
  },
  attr: function (name) {
    var k = vfsKey(name);
    if (Object.prototype.hasOwnProperty.call(VFS, k)) return 128;
    var pre = k + '\\';
    for (var key in VFS) if (key.indexOf(pre) === 0) return 16;
    return -1;
  },
  remove: function (name) {
    var k = vfsKey(name);
    if (!Object.prototype.hasOwnProperty.call(VFS, k)) return false;
    delete VFS[k];
    return true;
  },
  exit: function (code) { vfsExitCode = code; }
};

// Include などを VFS に入れる（include.js の ACTBA64_FILES: 相対パス → base64）
function vfsLoadBundle(bundle) {
  for (var name in bundle) {
    var b = atob(bundle[name]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    vfsPut('C:\\actba64\\' + name, u);
  }
}

// ソース（文字列）を C:\work\<name>.abp に置いてコンパイルする
//   返す値: { exitCode, output（コンパイラーの出力）, exe（Uint8Array か null）, ms }
function compileAbp(name, source) {
  var abp = 'C:\\work\\' + name + '.abp', exe = 'C:\\work\\' + name + '.exe';
  vfsPut(abp, vfsUtf8(source));
  delete VFS[vfsKey(exe)];
  vfsOut = [];
  vfsOpen = {};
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
