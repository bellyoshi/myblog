// abc.js — abc（ActiveBasic のソース .abp を 32 ビット x86 の .asm にするコンパイラー）を JavaScript に移したもの
//
// このファイルは web/abc/ の部品をつなげて作る（make-abc.js）。部品と元のファイルの対応:
//   00-head.js     組み込み関数（Mid$ など）、CharUtils / Utils / StrCompat / StringBuffer / FileIO / Common
//   02-globals.js  abcGlobals.abp（Const と Dim）
//   03-asm.js      abcAsm.abp（asm の出力、型・変数・定数の表）
//   04-runtime.js  abcAsm.abp の EnsureStringRt / EnsureHostRt（実行時ライブラリーの asm。機械変換）
//   05-lexer.js    abcLexer.abp（式をトークンに）
//   06-parser.js   abcParser.abp（トークンを AST に）
//   07-emit.js     abcEmit.abp（AST を asm に）
//   08-compile.js  abcCompile.abp（文のコンパイルと CompileBuffer、#include の展開）
//   09-main.js     abc.abp（Main）
//
// 使い方:  const abc = createAbc();
//          const r = abc.run(vfs, "test.abp");   // r.asm: Uint8Array（出力できなかったら null）, r.log: 文字列の配列
//   vfs.read(path) はファイルのバイト列（Uint8Array）か null を返す。path は元のとおり "\" 区切りのこともある。
//
// 元との対応のきまり:
//   String       → 1 バイト = 1 文字の JavaScript 文字列（CP932 の 2 バイト文字も 2 文字のまま）
//   Long         → number（あふれるところは | 0 と Math.imul で 32 ビットに折り返す）
//   *Byte の行   → Uint8Array
//   ByRef 引数   → 戻り値で返す（関数ごとに書いてある）
//   Print        → log に足す / End → AbcEnd を投げて止める
//   関数・変数の名前は元のまま（JavaScript でも名前に $ が使える）
(function (root) {
  "use strict";

  class AbcEnd extends Error {}

  function createAbc() {
  let log = [];
  let vfs = null;
  const Print = s => { log.push(s); };
  const End = () => { throw new AbcEnd("End"); };

  // ===== 組み込み関数（abc 自身のランタイム _rt_* と同じ動き。文字列は NUL まで）=====
  const Len = s => s.length;
  const Asc = s => (s.length > 0 ? s.charCodeAt(0) : 0);
  const Chr$ = c => ((c & 255) === 0 ? "" : String.fromCharCode(c & 255));
  function Left$(s, n) {
    if (n < 0) n = 0;
    if (n > s.length) n = s.length;
    return s.substring(0, n);
  }
  // _rt_Mid: 開始が 1 より前なら 1 から、数が負か残りより多ければ残り全部
  function Mid$(s, start, n) {
    if (n === undefined) n = -1;
    let st = start - 1;
    if (st < 0) st = 0;
    let rem = s.length - st;
    if (rem < 0) rem = 0;
    if (n < 0 || n > rem) n = rem;
    return s.substring(st, st + n);
  }
  const Right$ = (s, n) => Mid$(s, s.length - n + 1, n);
  const Str$ = v => String(v | 0);
  const Hex$ = v => (v >>> 0).toString(16).toUpperCase();
  // _rt_InStr: 開始が 1 より前なら 1。見つからなければ 0
  function InStr(start, hay, needle) {
    if (start < 1) start = 1;
    for (let i = start - 1; i < hay.length; i++) {
      let j = 0;
      while (j < needle.length && i + j < hay.length && hay.charCodeAt(i + j) === needle.charCodeAt(j)) j++;
      if (j === needle.length) return i + 1;
    }
    return 0;
  }
  // MakeStr(p): バイト列を NUL まで文字列にする
  function MakeStr(buf, off) {
    off = off || 0;
    let end = off;
    while (end < buf.length && buf[end] !== 0) end++;
    return bytesToStr(buf, off, end);
  }
  function bytesToStr(buf, from, to) {
    let s = "";
    for (let i = from; i < to; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, Math.min(to, i + 8192)));
    return s;
  }
  // 文字列の中の NUL まで（AB の String は C の文字列）
  const cstr = s => { const z = s.indexOf("\0"); return z < 0 ? s : s.substring(0, z); };

  // ===== CharUtils.abp =====
  const CH_TAB = 9, CH_NL = 10, CH_CR = 13, CH_SP = 32;
  const CH_DQUOTE = 34, CH_HASH = 35, CH_DOLLAR = 36, CH_AMP = 38, CH_SQUOTE = 39, CH_LPAREN = 40, CH_RPAREN = 41,
    CH_STAR = 42, CH_PLUS = 43, CH_COMMA = 44, CH_MINUS = 45, CH_DOT = 46, CH_SLASH = 47, CH_0 = 48, CH_9 = 57,
    CH_COLON = 58, CH_SEMI = 59, CH_LESS = 60, CH_EQ = 61, CH_GREATER = 62, CH_AT = 64, CH_LBRACK = 91,
    CH_BSLASH = 92, CH_RBRACK = 93, CH_UNDER = 95;
  const CH_A = 65, CH_F = 70, CH_H = 72, CH_I = 73, CH_X = 88, CH_Z = 90;
  const CH_LA = 97, CH_LB = 98, CH_LC = 99, CH_LD = 100, CH_LE = 101, CH_LF = 102, CH_LG = 103, CH_LH = 104,
    CH_LI = 105, CH_LJ = 106, CH_LK = 107, CH_LL = 108, CH_LM = 109, CH_LN = 110, CH_LO = 111, CH_LP = 112,
    CH_LQ = 113, CH_LR = 114, CH_LS = 115, CH_LT = 116, CH_LU = 117, CH_LV = 118, CH_LW = 119, CH_LX = 120,
    CH_LY = 121, CH_LZ = 122;
  const IsLower = c => (c >= CH_LA && c <= CH_LZ ? 1 : 0);
  const IsUpper = c => (c >= CH_A && c <= CH_Z ? 1 : 0);
  const IsAlphabet = c => (IsUpper(c) || IsLower(c) ? 1 : 0);
  const IsDigit = c => (c >= CH_0 && c <= CH_9 ? 1 : 0);
  const ToLowerChar = c => (IsUpper(c) ? c + 32 : c);

  // ===== Utils.abp =====
  const IsSpace = c => (c === CH_SP || c === CH_TAB || c === CH_CR || c === CH_NL ? 1 : 0);
  function Trim$(s) {
    const n = s.length;
    if (n === 0) return "";
    let i = 0;
    while (i < n && IsSpace(s.charCodeAt(i))) i++;
    let j = n - 1;
    while (j >= i && IsSpace(s.charCodeAt(j))) j--;
    if (j < i) return "";
    return Mid$(s, i + 1, j - i + 1);
  }

  // ===== StrCompat.abp =====
  function StrEqCI(a, b) {
    const n = a.length;
    if (n !== b.length) return 0;
    for (let i = 0; i < n; i++) if (ToLowerChar(a.charCodeAt(i)) !== ToLowerChar(b.charCodeAt(i))) return 0;
    return 1;
  }
  // バイトごとに A-Z だけ小文字にする（CP932 の 2 バイト目も対象になるのは元のとおり）
  function Lower$(s) {
    let r = "";
    for (let i = 0; i < s.length; i++) r += String.fromCharCode(ToLowerChar(s.charCodeAt(i)));
    return r;
  }
  function StartsWith(s, prefix) {
    return s.length >= prefix.length && s.substring(0, prefix.length) === prefix ? 1 : 0;
  }
  function StartsWithCI(s, prefix) {
    const m = prefix.length;
    if (s.length < m) return 0;
    for (let i = 0; i < m; i++) if (ToLowerChar(s.charCodeAt(i)) !== ToLowerChar(prefix.charCodeAt(i))) return 0;
    return 1;
  }
  function DirOf$(path) {
    let slashPos = 0;
    for (let i = 1; i <= path.length; i++) {
      const ch = Mid$(path, i, 1);
      if (ch === "\\" || ch === "/") slashPos = i;
    }
    return slashPos > 0 ? Left$(path, slashPos) : "";
  }

  // ===== StringBuffer.abp（中身は JavaScript の文字列）=====
  const SbNew = () => ({ s: "" });
  const SbClear = sb => { sb.s = ""; };
  const SbAppendStr = (sb, s) => { sb.s += cstr(s); };
  const SbAppendBytes = (sb, s) => { sb.s += s; };
  const SbAppendCRLF = sb => { sb.s += "\r\n"; };
  const SbAppendSb = (dst, src) => { dst.s += src.s; };
  const SbAppendByte = (sb, b) => { sb.s += String.fromCharCode(b & 255); };
  // 10 進。&H80000000 だけは符号を反転できないので 16 進で書く
  function SbAppendDec(sb, v) {
    v |= 0;
    if (v === -2147483648) { SbAppendStr(sb, "0x80000000"); return; }
    sb.s += String(v);
  }
  // dst を捨てて、src の中身を移す（src は空になる）
  const SbMove = (dst, src) => { dst.s = src.s; src.s = ""; };
  const SbLen = sb => sb.s.length;
  const SbIsEmpty = sb => (sb.s.length <= 0 ? 1 : 0);

  // ===== FileIO.abp / Common.abp =====
  // LoadFileToGlobal: 中身が 0 バイトのファイルは開けなかったのと同じ（元のとおり）
  let gLoadPtr = null;
  let gLastLoadSize = 0;
  function LoadFileToGlobal(path) {
    gLoadPtr = null;
    gLastLoadSize = 0;
    const b = vfs.read(path);
    if (!b || b.length <= 0) return;
    gLoadPtr = b;
    gLastLoadSize = b.length;
  }
  const FileExists = path => (vfs.read(path) ? 1 : 0);
  const GetTickCount = () => Date.now() | 0;

