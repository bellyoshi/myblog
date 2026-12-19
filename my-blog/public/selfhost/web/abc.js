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

  // ===== 02-globals.js — abcGlobals.abp（Const と Dim）=====
  // 配列は元の大きさで作り、String は ""、Long は 0 で始める（AB の Dim と同じ）

  const MAX_ARGS = 16;
  const MAX_LINE = 512;
  const MAX_VARS = 1024;
  const MAX_CONSTS = 256;
  const MAX_TYPES = 64;
  const MAX_TYPEDEFS = 64;
  const MAX_FIELDS = 256;
  const MAX_APIS = 24;
  const MAX_IF = 16;
  const MAX_LOOP = 16;
  const MAX_SELECT = 16;
  const MAX_PROCS = 512;
  const MAX_NAME_ARENA = 16384;

  const strs = n => new Array(n).fill("");
  const longs = n => new Array(n).fill(0);

  const gArgs = strs(MAX_ARGS);
  let gNArgs = 0;
  const gAsmArgs = strs(MAX_ARGS);
  const gSbData = SbNew();
  const gSbText = SbNew();
  const gSbProc = SbNew();
  const gSbRt = SbNew();
  const gSbOut = SbNew();
  const gSbTmp = SbNew();
  const gSbSaved = SbNew();
  const gSbExpand = SbNew();
  // FindType / TypeSizeOf 用の正規化バッファ（Lower$ のヒープを避ける）
  const gNormType = new Uint8Array(129);
  let gNormTypeLen = 0;
  let gStrCount = 0;
  let gUseMsgBox = 0;
  let gEmittedExit = 0;

  const gVarName = strs(MAX_VARS);
  const gVarOff = longs(MAX_VARS);
  const gVarSize = longs(MAX_VARS);
  const gVarCount = longs(MAX_VARS);
  const gVarIsPtr = longs(MAX_VARS);
  const gVarIsStr = longs(MAX_VARS);
  const gVarIsGlobal = longs(MAX_VARS);
  const gVarIsByRef = longs(MAX_VARS);
  const gVarTypeIdx = longs(MAX_VARS);
  let gNVars = 0;
  let gFrameSize = 0;
  let gLabelId = 0;
  const gIfElse = strs(MAX_IF);
  const gIfEnd = strs(MAX_IF);
  let gIfSp = 0;

  const gSelEnd = strs(MAX_SELECT);
  const gSelNext = strs(MAX_SELECT);
  const gSelStarted = longs(MAX_SELECT);
  const gSelSlotReady = longs(MAX_SELECT);
  let gSelSp = 0;

  const gConstName = strs(MAX_CONSTS);
  const gConstVal = longs(MAX_CONSTS);
  let gNConsts = 0;

  const gLoopTop = strs(MAX_LOOP);
  const gLoopCont = strs(MAX_LOOP);
  const gLoopEnd = strs(MAX_LOOP);
  const gLoopKind = longs(MAX_LOOP);
  const gForVar = strs(MAX_LOOP);
  const gForStep = strs(MAX_LOOP);
  let gLoopSp = 0;

  let gInProc = 0;
  let gProcName = "";
  let gProcIsFunc = 0;
  let gProcArgBytes = 0;
  let gRetOff = 0;
  let gSavedNVars = 0;
  let gSavedFrame = 0;
  // 保存するのはこの 8 つだけ（gVarTypeIdx は保存も復元もしない。元のとおり）
  const gSavedVarName = strs(MAX_VARS);
  const gSavedVarOff = longs(MAX_VARS);
  const gSavedVarSize = longs(MAX_VARS);
  const gSavedVarCount = longs(MAX_VARS);
  const gSavedVarIsPtr = longs(MAX_VARS);
  const gSavedVarIsStr = longs(MAX_VARS);
  const gSavedVarIsGlobal = longs(MAX_VARS);
  const gSavedVarIsByRef = longs(MAX_VARS);
  let gUseStringRt = 0;
  let gUseHostRt = 0;
  let gUseInput = 0;

  // Sub/Function のシグネチャ（ByRef 引数のビット。bit0 = 第 1 引数）
  const gSigName = strs(MAX_PROCS);
  const gSigByRef = longs(MAX_PROCS);
  let gNSigs = 0;

  // ユーザー定義 Type とフィールド
  const gTypeSize = longs(MAX_TYPES);
  const gTypeFirstField = longs(MAX_TYPES);
  const gTypeLastField = longs(MAX_TYPES);
  let gNTypes = 0;
  // 型名などの名前は MakeStr せずにバイトのアリーナへ
  const gNameArena = new Uint8Array(MAX_NAME_ARENA + 1);
  let gNameArenaUsed = 0;
  const gTypeNameOff = longs(MAX_TYPES);
  const gTypeNameLen = longs(MAX_TYPES);
  const gTypeDefNameOff = longs(MAX_TYPEDEFS);
  const gTypeDefNameLen = longs(MAX_TYPEDEFS);
  const gTypeDefTargetOff = longs(MAX_TYPEDEFS);
  const gTypeDefTargetLen = longs(MAX_TYPEDEFS);
  let gNTypeDefs = 0;
  const gFieldType = longs(MAX_FIELDS);
  const gFieldNameOff = longs(MAX_FIELDS);
  const gFieldNameLen = longs(MAX_FIELDS);
  const gFieldOff = longs(MAX_FIELDS);
  const gFieldSize = longs(MAX_FIELDS);
  const gFieldCount = longs(MAX_FIELDS);
  const gFieldIsPtr = longs(MAX_FIELDS);
  const gFieldElemSize = longs(MAX_FIELDS);
  const gFieldNext = longs(MAX_FIELDS);
  let gNFields = 0;
  let gInType = 0;
  let gCurType = 0;
  // EmitMemberAddr / EmitMemberLValue が最後に見つけたフィールド
  let gLastFieldIdx = 0;

  let gApiExternLines = "";
  const gIncludeStack = strs(16);

  let gExpandResult = "";
  let gCompileOk = 0;
  let gSrcLine = 0;
  let gSrcLineText = "";
  // EmitLValueAddr / メンバー代入の、最後の左辺のサイズ（バイト）
  let gLValueSize = 0;

  // abcTime.abp
  const ABC_TIME_DEBUG = 1;
  const AbcTick = () => GetTickCount();
  function AbcTimePrint(name, t0, t1) {
    if (ABC_TIME_DEBUG === 0) return;
    Print("time: " + name + "=" + Trim$(Str$(t1 - t0)) + "ms");
  }

  // ===== 03-asm.js — abcAsm.abp（asm の出力 / 型・変数 / 定数）=====
  // 「*Bytes」で終わる関数の p は、元では StrPtr(lineStr)。ここでは文字列そのものを渡して charCodeAt で読む。

  function EmitAsm(line) {
    SbAppendStr(gSbText, "    ");
    SbAppendStr(gSbText, line);
    SbAppendCRLF(gSbText);
  }
  // prefix + 10 進の数
  function EmitAsmImm(prefix, v) {
    SbAppendStr(gSbText, "    ");
    SbAppendStr(gSbText, prefix);
    SbAppendDec(gSbText, v);
    SbAppendCRLF(gSbText);
  }
  function EmitAsm2(a, b) {
    SbAppendStr(gSbText, "    ");
    SbAppendStr(gSbText, a);
    SbAppendStr(gSbText, b);
    SbAppendCRLF(gSbText);
  }
  const EmitAsmEbxMem = op => EmitAsm(op + "[ebx]");
  const EmitAsmLoadEbx = () => EmitAsmEbxMem("mov eax, ");
  const EmitAsmStoreEbx = () => EmitAsm("mov [ebx], eax");
  const EmitAsmStoreEbxReg = reg => EmitAsm("mov [ebx], " + reg);
  function EmitLabel(lab) {
    SbAppendStr(gSbText, lab);
    SbAppendStr(gSbText, ":");
    SbAppendCRLF(gSbText);
  }
  function NewLabel$() {
    gLabelId = gLabelId + 1;
    return "L" + Trim$(Str$(gLabelId));
  }

  const IsIdentStart = c => (IsAlphabet(c) || c === CH_UNDER ? 1 : 0);
  const IsIdentChar2 = c => (IsIdentStart(c) || IsDigit(c) || c === CH_DOLLAR ? 1 : 0);
  function IsIdentName(s) {
    const t = Trim$(s);
    const n = t.length;
    if (n === 0) return 0;
    if (!IsIdentStart(t.charCodeAt(0))) return 0;
    for (let i = 1; i < n; i++) if (!IsIdentChar2(t.charCodeAt(i))) return 0;
    return 1;
  }

  // openPos（0 始まり）の ( か [ に対応する閉じの位置。なければ -1
  function MatchClose(p, n, openPos) {
    if (openPos < 0 || openPos >= n) return -1;
    const openCh = p.charCodeAt(openPos);
    let closeCh;
    if (openCh === CH_LPAREN) closeCh = CH_RPAREN;
    else if (openCh === CH_LBRACK) closeCh = CH_RBRACK;
    else return -1;
    let depth = 1, inQ = 0;
    for (let i = openPos + 1; i < n; i++) {
      const c = p.charCodeAt(i);
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === openCh) {
        depth++;
      } else if (c === closeCh) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  // openParen / closeParen はどちらも 1 始まり
  function ArgsBetween$(expr, openParen, closeParen) {
    const n = closeParen - openParen - 1;
    return n <= 0 ? "" : Trim$(Mid$(expr, openParen + 1, n));
  }

  function IsNumStr(s) {
    const t = Trim$(s);
    const n = t.length;
    if (n === 0) return 0;
    let i = 0;
    const c0 = t.charCodeAt(0);
    if (c0 === CH_MINUS || c0 === CH_PLUS) {
      i = 1;
      if (n === 1) return 0;
    }
    if (i + 1 < n && t.charCodeAt(i) === CH_AMP && (t.charCodeAt(i + 1) === CH_H || t.charCodeAt(i + 1) === CH_LH)) return 1;
    for (; i < n; i++) if (!IsDigit(t.charCodeAt(i))) return 0;
    return 1;
  }

  // 16 進の 1 桁を足す（数字でも a-f / A-F でもなければ 0 を足す。元のとおり）
  function hexDigitVal(c) {
    if (IsDigit(c)) return c - CH_0;
    if (IsLower(c) && c <= CH_LF) return c - CH_LA + 10;
    if (IsUpper(c) && c <= CH_F) return c - CH_A + 10;
    return 0;
  }

  function ParseNum(s) {
    const t = Trim$(s);
    const n = t.length;
    let sign = 1, i = 0, v = 0;
    const c0 = n > 0 ? t.charCodeAt(0) : 0;
    if (c0 === CH_MINUS) { sign = -1; i = 1; }
    else if (c0 === CH_PLUS) i = 1;
    if (i + 1 < n && t.charCodeAt(i) === CH_AMP && (t.charCodeAt(i + 1) === CH_H || t.charCodeAt(i + 1) === CH_LH)) {
      for (i += 2; i < n; i++) v = (Math.imul(v, 16) + hexDigitVal(t.charCodeAt(i))) | 0;
      return Math.imul(v, sign);
    }
    for (; i < n; i++) v = (Math.imul(v, 10) + (t.charCodeAt(i) - CH_0)) | 0;
    return Math.imul(v, sign);
  }

  // p[start..start+length) を数として読む。戻り値 { v, ok }（元は ByRef ok）
  function ParseNumBytes(p, start, length) {
    const bad = { v: 0, ok: 0 };
    if (length <= 0) return bad;
    let i = start, hi = start + length - 1;
    while (i <= hi && (p.charCodeAt(i) === CH_SP || p.charCodeAt(i) === CH_TAB)) i++;
    while (hi >= i && (p.charCodeAt(hi) === CH_SP || p.charCodeAt(hi) === CH_TAB)) hi--;
    if (i > hi) return bad;
    let sign = 1, v = 0;
    if (p.charCodeAt(i) === CH_MINUS) { sign = -1; i++; }
    else if (p.charCodeAt(i) === CH_PLUS) i++;
    if (i > hi) return bad;
    if (i + 1 <= hi && p.charCodeAt(i) === CH_AMP && (p.charCodeAt(i + 1) === CH_H || p.charCodeAt(i + 1) === CH_LH)) {
      i += 2;
      if (i > hi) return bad;
      for (; i <= hi; i++) {
        const c = p.charCodeAt(i);
        v = Math.imul(v, 16);
        if (IsDigit(c)) v = (v + (c - CH_0)) | 0;
        else if (IsLower(c) && c <= CH_LF) v = (v + (c - CH_LA + 10)) | 0;
        else if (IsUpper(c) && c <= CH_F) v = (v + (c - CH_A + 10)) | 0;
        else return bad;
      }
      return { v: Math.imul(v, sign), ok: 1 };
    }
    for (; i <= hi; i++) {
      const c = p.charCodeAt(i);
      if (!IsDigit(c)) return bad;
      v = (Math.imul(v, 10) + (c - CH_0)) | 0;
    }
    return { v: Math.imul(v, sign), ok: 1 };
  }

  function FindVar(name) {
    const n = Lower$(name);
    for (let i = 0; i < gNVars; i++) if (gVarName[i] === n) return i;
    return -1;
  }
  function FindConst(name) {
    NormTypeName(name);
    return FindConstNorm();
  }
  function FindConstNorm() {
    for (let i = 0; i < gNConsts; i++) if (NormEqStored(gConstName[i])) return i;
    return -1;
  }

  // ----- gNormType（前後の空白を除いて小文字にした名前。127 バイトまで）-----
  function normFromChars(get, lo, hi) {
    let o = 0;
    for (let i = lo; i <= hi; i++) {
      if (o >= 127) break;
      gNormType[o++] = ToLowerChar(get(i));
    }
    gNormType[o] = 0;
    gNormTypeLen = o;
  }
  function NormTypeName(typeName) {
    const n = typeName.length;
    gNormTypeLen = 0;
    if (n <= 0) { gNormType[0] = 0; return; }
    let lo = 0;
    while (lo < n) {
      const c = typeName.charCodeAt(lo);
      if (c !== CH_SP && c !== CH_TAB) break;
      lo++;
    }
    if (lo >= n) { gNormType[0] = 0; return; }
    let hi = n - 1;
    while (hi > lo) {
      const c = typeName.charCodeAt(hi);
      if (c !== CH_SP && c !== CH_TAB) break;
      hi--;
    }
    normFromChars(i => typeName.charCodeAt(i), lo, hi);
  }
  const normStr = () => bytesToStr(gNormType, 0, gNormTypeLen);
  function NormEqStored(stored) {
    const n = stored.length;
    if (n !== gNormTypeLen) return 0;
    for (let i = 0; i < n; i++) if (stored.charCodeAt(i) !== gNormType[i]) return 0;
    return 1;
  }
  function ArenaEqNorm(off, n) {
    if (n !== gNormTypeLen) return 0;
    if (n === 0) return 1;
    if (off < 0 || off + n > gNameArenaUsed) return 0;
    for (let i = 0; i < n; i++) if (gNameArena[off + i] !== gNormType[i]) return 0;
    return 1;
  }
  function ArenaPutNorm() {
    if (gNormTypeLen < 0) return -1;
    if (gNameArenaUsed + gNormTypeLen + 1 > MAX_NAME_ARENA) {
      Print("name arena full");
      return -1;
    }
    const o = gNameArenaUsed;
    for (let i = 0; i < gNormTypeLen; i++) gNameArena[o + i] = gNormType[i];
    gNameArena[o + gNormTypeLen] = 0;
    gNameArenaUsed = o + gNormTypeLen + 1;
    return o;
  }
  function ArenaPutBytes(p, start, length) {
    if (length <= 0) {
      if (gNameArenaUsed + 1 > MAX_NAME_ARENA) return -1;
      const o = gNameArenaUsed;
      gNameArena[o] = 0;
      gNameArenaUsed = o + 1;
      return o;
    }
    let lo = start, hi = start + length - 1;
    while (lo <= hi) { const c = p.charCodeAt(lo); if (c !== CH_SP && c !== CH_TAB) break; lo++; }
    while (hi >= lo) { const c = p.charCodeAt(hi); if (c !== CH_SP && c !== CH_TAB) break; hi--; }
    const n = lo > hi ? 0 : hi - lo + 1;
    if (gNameArenaUsed + n + 1 > MAX_NAME_ARENA) {
      Print("name arena full");
      return -1;
    }
    const o = gNameArenaUsed;
    for (let i = 0; i < n; i++) gNameArena[o + i] = p.charCodeAt(lo + i) & 255;
    gNameArena[o + n] = 0;
    gNameArenaUsed = o + n + 1;
    return o;
  }
  function ArenaMakeStr$(off, n) {
    if (n <= 0 || off < 0) return "";
    if (n > 127) n = 127;
    if (off + n > gNameArenaUsed) return "";
    return MakeStr(gNameArena.subarray(off, off + n));
  }
  function CopyArenaToNorm(off, n) {
    gNormTypeLen = 0;
    gNormType[0] = 0;
    if (n <= 0 || off < 0) return;
    if (off + n > gNameArenaUsed) return;
    let lo = 0;
    while (lo < n) { const c = gNameArena[off + lo]; if (c !== CH_SP && c !== CH_TAB) break; lo++; }
    if (lo >= n) return;
    let hi = n - 1;
    while (hi > lo) { const c = gNameArena[off + hi]; if (c !== CH_SP && c !== CH_TAB) break; hi--; }
    normFromChars(i => gNameArena[off + i], lo, hi);
  }

  // 組み込みの型の大きさ。見つからなければユーザー定義 Type から探す
  const BUILTIN_TYPE_SIZE = {
    byte: 1, word: 2, long: 4, dword: 4, handle: 4, string: 4, integer: 4, voidptr: 4, long_ptr: 4, ulong_ptr: 4,
  };
  function TypeSizeOfNorm() {
    const s = normStr();
    if (Object.prototype.hasOwnProperty.call(BUILTIN_TYPE_SIZE, s)) return BUILTIN_TYPE_SIZE[s];
    for (let i = 0; i < gNTypes; i++) if (ArenaEqNorm(gTypeNameOff[i], gTypeNameLen[i])) return gTypeSize[i];
    return 0;
  }
  function TypeSizeOf(typeName) {
    NormTypeName(typeName);
    return TypeSizeOfNorm();
  }
  function FindTypeNorm() {
    for (let i = 0; i < gNTypes; i++) if (ArenaEqNorm(gTypeNameOff[i], gTypeNameLen[i])) return i;
    return -1;
  }
  function FindType(typeName) {
    NormTypeName(typeName);
    return FindTypeNorm();
  }
  function FindTypeDefNorm() {
    for (let i = 0; i < gNTypeDefs; i++) if (ArenaEqNorm(gTypeDefNameOff[i], gTypeDefNameLen[i])) return i;
    return -1;
  }

  // gNormType の先頭の * を取る（取ったら isPtr = 1）
  function stripStars(isPtr) {
    let start = 0;
    while (start < gNormTypeLen && gNormType[start] === CH_STAR) {
      isPtr = 1;
      start++;
      while (start < gNormTypeLen && (gNormType[start] === CH_SP || gNormType[start] === CH_TAB)) start++;
    }
    if (start > 0) {
      let o = 0;
      for (let i = start; i < gNormTypeLen; i++) {
        if (o >= 127) break;
        gNormType[o++] = gNormType[i];
      }
      gNormType[o] = 0;
      gNormTypeLen = o;
    }
    return isPtr;
  }
  // gNormType の上で TypeDef と *T を展開する。戻り値は isPtr（元は ByRef）
  function ExpandTypeNameNorm() {
    let isPtr = 0;
    for (let guard = 0; guard < 16; guard++) {
      isPtr = stripStars(isPtr);
      const td = FindTypeDefNorm();
      if (td < 0) break;
      CopyArenaToNorm(gTypeDefTargetOff[td], gTypeDefTargetLen[td]);
    }
    return stripStars(isPtr);
  }
  // 戻り値 { typeName, isPtr }（元は ByRef 2 つ）
  function ExpandTypeName(typeName) {
    NormTypeName(typeName);
    const isPtr = ExpandTypeNameNorm();
    return { typeName: MakeStr(gNormType), isPtr };
  }

  function NormTypeBytes(p, start, length) {
    gNormTypeLen = 0;
    gNormType[0] = 0;
    if (length <= 0) return;
    let lo = start, hi = start + length - 1;
    while (lo <= hi) { const c = p.charCodeAt(lo); if (c !== CH_SP && c !== CH_TAB) break; lo++; }
    while (hi >= lo) { const c = p.charCodeAt(hi); if (c !== CH_SP && c !== CH_TAB) break; hi--; }
    normFromChars(i => p.charCodeAt(i), lo, hi);
  }

  function SliceToStr$(p, start, length) {
    if (length <= 0) return "";
    let lo = start, hi = start + length - 1;
    while (lo <= hi) { const c = p.charCodeAt(lo); if (c !== CH_SP && c !== CH_TAB) break; lo++; }
    while (hi >= lo) { const c = p.charCodeAt(hi); if (c !== CH_SP && c !== CH_TAB) break; hi--; }
    if (hi - lo + 1 > 255) hi = lo + 254;
    if (lo > hi) return "";
    return cstr(p.substring(lo, hi + 1));
  }

  function IsIdentBytes(p, start, length) {
    if (length <= 0) return 0;
    let lo = start, hi = start + length - 1;
    while (lo <= hi) { const c = p.charCodeAt(lo); if (c !== CH_SP && c !== CH_TAB) break; lo++; }
    while (hi >= lo) { const c = p.charCodeAt(hi); if (c !== CH_SP && c !== CH_TAB) break; hi--; }
    if (lo > hi) return 0;
    if (!IsIdentStart(p.charCodeAt(lo))) return 0;
    for (let i = lo + 1; i <= hi; i++) if (!IsIdentChar2(p.charCodeAt(i))) return 0;
    return 1;
  }

  // TypeDef Name = Target（"TypeDef " の 8 文字は呼ぶ側で確かめてある）
  function CompileTypeDef(p) {
    const n = p.length;
    let eq = -1;
    for (let i = 8; i < n; i++) if (p.charCodeAt(i) === CH_EQ) { eq = i; break; }
    if (eq < 0) { Print("bad TypeDef"); return 0; }
    if (!IsIdentBytes(p, 8, eq - 8)) { Print("bad TypeDef"); return 0; }
    NormTypeBytes(p, 8, eq - 8);
    if (gNormTypeLen === 0) { Print("bad TypeDef"); return 0; }
    const nameLen = gNormTypeLen;
    let td = FindTypeDefNorm();
    if (td >= 0) {
      // 同じ行き先なら二度目もよい（大文字小文字は区別しない）
      let j = eq + 1;
      while (j < n && (p.charCodeAt(j) === CH_SP || p.charCodeAt(j) === CH_TAB)) j++;
      let tgtLen = n - j;
      while (tgtLen > 0) {
        const ca = p.charCodeAt(j + tgtLen - 1);
        if (ca !== CH_SP && ca !== CH_TAB) break;
        tgtLen--;
      }
      if (gTypeDefTargetLen[td] === tgtLen) {
        let i = 0;
        while (i < tgtLen) {
          if (ToLowerChar(gNameArena[gTypeDefTargetOff[td] + i]) !== ToLowerChar(p.charCodeAt(j + i))) break;
          i++;
        }
        if (i === tgtLen) return 1;
      }
      Print("duplicate TypeDef: " + MakeStr(gNormType));
      return 0;
    }
    if (gNTypeDefs >= MAX_TYPEDEFS) { Print("too many TypeDef"); return 0; }
    const nameOff = ArenaPutNorm();
    if (nameOff < 0) return 0;
    const tgtOff = ArenaPutBytes(p, eq + 1, n - eq - 1);
    if (tgtOff < 0) return 0;
    let tgtLen = 0;
    while (gNameArena[tgtOff + tgtLen] !== 0) tgtLen++;
    if (tgtLen === 0) { Print("bad TypeDef"); return 0; }
    td = gNTypeDefs;
    gTypeDefNameOff[td] = nameOff;
    gTypeDefNameLen[td] = nameLen;
    gTypeDefTargetOff[td] = tgtOff;
    gTypeDefTargetLen[td] = tgtLen;
    gNTypeDefs++;
    return 1;
  }

  function FindField(typeIdx, fieldName) {
    NormTypeName(fieldName);
    if (typeIdx < 0 || typeIdx >= gNTypes) return -1;
    for (let i = gTypeFirstField[typeIdx]; i >= 0; i = gFieldNext[i]) {
      if (ArenaEqNorm(gFieldNameOff[i], gFieldNameLen[i])) return i;
    }
    return -1;
  }

  function EmitLoadSized(size) {
    if (size === 1) EmitAsm("movzx eax, [ebx]");
    else if (size === 2) EmitAsm("movzx eax, word [ebx]");
    else EmitAsmLoadEbx();
  }
  function EmitStoreSized(size) {
    if (size === 1) EmitAsmStoreEbxReg("al");
    else if (size === 2) EmitAsmStoreEbxReg("ax");
    else EmitAsmStoreEbx();
  }

  // base.field / base->field のアドレスを ebx に。戻り値はフィールドの大きさ、失敗は null（元は ByRef fieldSize）
  function EmitMemberAddr(access) {
    let baseName, fieldName;
    let p = InStr(1, access, "->");
    if (p > 0) {
      baseName = Trim$(Left$(access, p - 1));
      fieldName = Trim$(Mid$(access, p + 2, access.length - p - 1));
    } else {
      p = InStr(1, access, ".");
      if (p === 0) {
        Print("error: member access needs . or -> : " + access);
        return null;
      }
      baseName = Trim$(Left$(access, p - 1));
      fieldName = Trim$(Mid$(access, p + 1, access.length - p));
    }
    const vi = FindVar(baseName);
    if (vi < 0) {
      Print("error: undeclared variable in member access: " + baseName + " (from " + access + ")");
      return null;
    }
    if (gVarTypeIdx[vi] < 0) {
      Print("error: not a Type variable (need Dim x As SomeType): " + baseName + " (from " + access + ")");
      return null;
    }
    const fi = FindField(gVarTypeIdx[vi], fieldName);
    if (fi < 0) {
      const ti = gVarTypeIdx[vi];
      Print("error: unknown field '" + fieldName + "' in " + access + " (type " + ArenaMakeStr$(gTypeNameOff[ti], gTypeNameLen[ti]) + ")");
      return null;
    }
    if (gVarIsPtr[vi] !== 0) {
      EmitLoadVar(vi);
      EmitAsm("mov ebx, eax");
    } else {
      EmitAddrOfVar(vi);
    }
    if (gFieldOff[fi] !== 0) EmitAsmImm("add ebx, ", gFieldOff[fi]);
    gLastFieldIdx = fi;
    return gFieldSize[fi];
  }

  // stdcall の API が引数に使うバイト数。知らない名前は -1
  const API_BYTES = {
    exitprocess: 4, getcommandlinea: 0, getcommandline: 0, lstrlena: 4, lstrlen: 4, messageboxa: 16, messagebox: 16,
    getprocessheap: 0, heapalloc: 12, heapfree: 12, lstrcpya: 8, lstrcpy: 8, lstrcata: 8, lstrcat: 8, lstrcmpa: 8,
    lstrcmp: 8, createfilea: 28, createfile: 28, readfile: 20, writefile: 20, closehandle: 4, getfilesize: 8,
    getmodulefilenamea: 12, getmodulefilename: 12, getfileattributesa: 4, getfileattributes: 4, deletefilea: 4,
    deletefile: 4, createprocessa: 40, createprocess: 40, waitforsingleobject: 8, getstdhandle: 4, gettickcount: 0,
    getmodulehandlea: 4, getmodulehandle: 4, createwindowexa: 48, createwindowex: 48, defwindowproca: 16,
    defwindowproc: 16, sendmessagea: 16, sendmessage: 16, getdlgitem: 8, destroywindow: 4, loadicona: 8, loadicon: 8,
    loadcursora: 8, loadcursor: 8, registerclassexa: 4, registerclassex: 4, enablewindow: 8, getwindow: 8,
    postmessagea: 16, postmessage: 16, postquitmessage: 4, getmessagea: 16, getmessage: 16, translatemessage: 4,
    dispatchmessagea: 4, dispatchmessage: 4, createfonta: 56, createfont: 56, createsolidbrush: 4, getsyscolor: 4,
    deleteobject: 4,
  };
  function ApiBytes(name) {
    const n = Lower$(name);
    return Object.prototype.hasOwnProperty.call(API_BYTES, n) ? API_BYTES[n] : -1;
  }

  // ANSI 版の API 名へ
  const API_ANSI = {
    getcommandline: "GetCommandLineA", lstrlen: "lstrlenA", lstrcpy: "lstrcpyA", lstrcat: "lstrcatA",
    lstrcmp: "lstrcmpA", createfile: "CreateFileA", getfileattributes: "GetFileAttributesA",
    messagebox: "MessageBoxA", getmodulefilename: "GetModuleFileNameA", deletefile: "DeleteFileA",
    createprocess: "CreateProcessA", getmodulehandle: "GetModuleHandleA", createwindowex: "CreateWindowExA",
    defwindowproc: "DefWindowProcA", sendmessage: "SendMessageA", loadicon: "LoadIconA", loadcursor: "LoadCursorA",
    registerclassex: "RegisterClassExA", postmessage: "PostMessageA", getmessage: "GetMessageA",
    dispatchmessage: "DispatchMessageA", createfont: "CreateFontA",
  };
  // ActiveBasic の組み込み → 自前のランタイム（kernel32 にはない）
  const HOST_RT = {
    makestr: "_rt_MakeStr", instr: "_rt_InStr", memcpy: "_rt_Memcpy", fillmemory: "_rt_FillMemory",
    malloc: "_rt_Malloc", calloc: "_rt_Calloc", free: "_rt_Free",
  };
  function EmitCallName(name) {
    const n = Lower$(name);
    if (Object.prototype.hasOwnProperty.call(HOST_RT, n)) {
      EnsureHostRt();
      EmitAsm("call " + HOST_RT[n]);
      return;
    }
    const apiName = Object.prototype.hasOwnProperty.call(API_ANSI, n) ? API_ANSI[n] : name;
    const b = ApiBytes(apiName);
    if (b >= 0) {
      const sym = "_" + apiName + "@" + Trim$(Str$(b));
      if (InStr(1, gApiExternLines, "extern " + sym + Chr$(CH_CR)) === 0) {
        gApiExternLines = gApiExternLines + "extern " + sym + Chr$(CH_CR) + Chr$(CH_NL);
      }
      EmitAsm("call " + sym);
    } else {
      EmitAsm("call _" + name);
    }
  }

  function AddVarEx(name, elemSize, count, isPtr, isStr) {
    if (FindVar(name) >= 0) {
      Print("duplicate Dim: " + name);
      return -1;
    }
    if (gNVars >= MAX_VARS) {
      Print("too many variables");
      return -1;
    }
    let bytes;
    if (isPtr !== 0) bytes = 4;
    else if (isStr !== 0) bytes = Math.imul(4, count);
    else bytes = Math.imul(elemSize, count);
    if (bytes <= 0) {
      Print("bad variable size");
      return -1;
    }
    const idx = gNVars;
    gVarName[idx] = Lower$(name);
    const isGlob = gInProc === 0 ? 1 : 0;
    gVarIsGlobal[idx] = isGlob;
    if (isGlob !== 0) {
      // モジュール変数は .data に置く（手続きの中から ebp 相対では触れないため）
      gVarOff[idx] = 0;
      SbAppendStr(gSbData, "    v_" + gVarName[idx] + ":");
      SbAppendCRLF(gSbData);
      SbAppendStr(gSbData, "    times " + Trim$(Str$(bytes)) + " db 0");
      SbAppendCRLF(gSbData);
    } else {
      gFrameSize = (gFrameSize + bytes) | 0;
      gVarOff[idx] = -gFrameSize | 0;
    }
    gVarSize[idx] = elemSize;
    if (isStr !== 0) gVarSize[idx] = 4;
    if (isPtr !== 0) gVarSize[idx] = elemSize;
    gVarCount[idx] = count;
    gVarIsPtr[idx] = isPtr;
    gVarIsStr[idx] = isStr;
    gVarIsByRef[idx] = 0;
    gVarTypeIdx[idx] = -1;
    gNVars++;
    return idx;
  }
  const AddVar = name => AddVarEx(name, 4, 1, 0, 0);

  // ebx = 変数の置き場所（ByRef 引数ならスタック上のポインターそのものの場所）
  function EmitAddrVar(idx) {
    if (gVarIsGlobal[idx] !== 0) {
      EmitAsm("mov ebx, v_" + gVarName[idx]);
    } else {
      EmitAsm("mov ebx, ebp");
      EmitAsmImm("add ebx, ", gVarOff[idx]);
    }
  }
  // ebx = 中身のアドレス（ByRef ならスロットからポインターを読む）
  function EmitAddrOfVar(idx) {
    EmitAddrVar(idx);
    if (gVarIsByRef[idx] !== 0) EmitAsm("mov ebx, [ebx]");
  }
  function EmitLoadVar(idx) {
    EmitAddrOfVar(idx);
    if (gVarIsPtr[idx] !== 0 || gVarIsStr[idx] !== 0 || gVarSize[idx] === 4) EmitAsmLoadEbx();
    else if (gVarSize[idx] === 1) EmitAsm("movzx eax, [ebx]");
    else if (gVarSize[idx] === 2) EmitAsm("movzx eax, word [ebx]");
    else { Print("unsupported load size"); End(); }
  }
  function EmitStoreVar(idx) {
    EmitAddrOfVar(idx);
    if (gVarIsPtr[idx] !== 0 || gVarIsStr[idx] !== 0 || gVarSize[idx] === 4) EmitAsmStoreEbx();
    else if (gVarSize[idx] === 1) EmitAsmStoreEbxReg("al");
    else if (gVarSize[idx] === 2) EmitAsmStoreEbxReg("ax");
    else { Print("unsupported store size"); End(); }
  }

  // eax = 添字 → ebx = 要素のアドレス
  function EmitScaleAddBase(idx) {
    if (gVarIsPtr[idx] !== 0) {
      EmitAsm("push eax");
      EmitLoadVar(idx);
      EmitAsm("mov ebx, eax");
      EmitAsm("pop eax");
    } else {
      if (gVarCount[idx] <= 1) {
        Print("not an array: " + gVarName[idx]);
        End();
      }
      EmitAsm("push eax");
      EmitAddrVar(idx);
      EmitAsm("pop eax");
    }
    if (gVarSize[idx] > 1) {
      EmitAsm("mov ecx, " + Trim$(Str$(gVarSize[idx])));
      EmitAsm("imul eax, ecx");
    }
    EmitAsm("add ebx, eax");
  }

  // 深さ 0 の 1 文字の演算子（右から探す）。<> <= >= の一部は飛ばす。戻り値は 1 始まり、なければ 0
  function FindOp1(expr, ch) {
    const n = expr.length;
    const oc = Asc(ch);
    let depth = 0, inQ = 0;
    for (let i = n - 1; i >= 0; i--) {
      const c = expr.charCodeAt(i);
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === CH_RPAREN || c === CH_RBRACK) {
        depth++;
      } else if (c === CH_LPAREN || c === CH_LBRACK) {
        depth--;
      } else if (depth === 0 && c === oc) {
        if (ch === "=") {
          const b = i > 0 ? expr.charCodeAt(i - 1) : 0;
          if (!(i > 0 && (b === CH_LESS || b === CH_GREATER || b === CH_EQ))) return i + 1;
        } else if (ch === "<") {
          const a = i + 1 < n ? expr.charCodeAt(i + 1) : 0;
          if (!(i + 1 < n && (a === CH_EQ || a === CH_GREATER))) return i + 1;
        } else if (ch === ">") {
          if (!(i + 1 < n && expr.charCodeAt(i + 1) === CH_EQ)) return i + 1;
        } else {
          return i + 1;
        }
      }
    }
    return 0;
  }

  // 文字列リテラル（"..." か '...'）。途中に同じ引用符があればリテラルではない
  function IsStringLit(s) {
    const t = Trim$(s);
    const n = t.length;
    if (n < 2) return 0;
    const q = t.charCodeAt(0);
    if (q !== CH_DQUOTE && q !== CH_SQUOTE) return 0;
    if (t.charCodeAt(n - 1) !== q) return 0;
    for (let i = 1; i < n - 1; i++) if (t.charCodeAt(i) === q) return 0;
    return 1;
  }

  // 文字列リテラルを .data に置いてラベルを返す。中身はいつも数のバイト列で書く
  function AddStringLit$(s) {
    const t = Trim$(s);
    const label = "str_" + Trim$(Str$(gStrCount));
    const n = t.length - 2;
    const lit = n <= 0 ? "" : Mid$(t, 2, n);
    SbAppendStr(gSbData, "    ");
    SbAppendStr(gSbData, label);
    SbAppendStr(gSbData, " db ");
    if (lit.length === 0) {
      SbAppendByte(gSbData, CH_0);
    } else {
      for (let i = 0; i < lit.length; i++) {
        if (i > 0) SbAppendStr(gSbData, ", ");
        SbAppendDec(gSbData, lit.charCodeAt(i) & 255);
      }
      SbAppendStr(gSbData, ", 0");
    }
    SbAppendCRLF(gSbData);
    gStrCount++;
    return label;
  }

  function IsStringExpr(expr) {
    const e = Trim$(expr);
    if (IsStringLit(e)) return 1;
    const n = e.length;
    if (n >= 2 && e.charCodeAt(0) === CH_LPAREN && e.charCodeAt(n - 1) === CH_RPAREN) {
      return IsStringExpr(Mid$(e, 2, n - 2));
    }
    const pos = FindOp1(e, "+");
    if (pos > 0) {
      if (IsStringExpr(Left$(e, pos - 1)) || IsStringExpr(Mid$(e, pos + 1, e.length - pos))) return 1;
    }
    const l5 = Lower$(Left$(e, 5)), l6 = Lower$(Left$(e, 6));
    if (l5 === "chr$(" || l6 === "left$(" || l5 === "mid$(" || l5 === "str$(" || l5 === "hex$(") return 1;
    let idx = FindVar(e);
    if (idx >= 0) return gVarIsStr[idx];
    // gArgs(i) などの String 配列の要素
    for (let i = 0; i < n; i++) {
      const c = e.charCodeAt(i);
      if (c === CH_LPAREN || c === CH_LBRACK) {
        idx = FindVar(Trim$(Left$(e, i)));
        return idx >= 0 ? gVarIsStr[idx] : 0;
      }
    }
    return 0;
  }

  function RtLine(line) {
    SbAppendStr(gSbRt, line);
    SbAppendCRLF(gSbRt);
  }

  // ===== 04-runtime.js — abcAsm.abp の EnsureStringRt / EnsureHostRt（gen-runtime.py で機械変換）=====
  // 実行時ライブラリーの asm を 1 行ずつ gSbRt に書く。"[" は元では Chr$(CH_LBRACK) と書いてある。

  function EnsureStringRt() {
    if (gUseStringRt !== 0) return;
    gUseStringRt = 1;
    SbAppendStr(gSbData, "    str_empty db 0");
    SbAppendCRLF(gSbData);
    RtLine("_rt_Len:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_len_zero");
    RtLine("    push eax");
    RtLine("    call _lstrlenA@4");
    RtLine("    jmp rt_len_done");
    RtLine("rt_len_zero:");
    RtLine("    mov eax, 0");
    RtLine("rt_len_done:");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Asc:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_asc_zero");
    RtLine("    mov ebx, eax");
    RtLine("    movzx eax, " + "[" + "ebx" + "]");
    RtLine("    jmp rt_asc_done");
    RtLine("rt_asc_zero:");
    RtLine("    mov eax, 0");
    RtLine("rt_asc_done:");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Chr:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push 2");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov edi, eax");
    RtLine("    mov ebx, eax");
    RtLine("    mov eax, esi");
    RtLine("    mov " + "[" + "ebx" + "]" + ", al");
    RtLine("    add ebx, 1");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "ebx" + "]" + ", al");
    RtLine("    mov eax, edi");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Cat:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    cmp edi, 0");
    RtLine("    jne rt_cat_a_ok");
    RtLine("    push str_empty");
    RtLine("    pop edi");
    RtLine("rt_cat_a_ok:");
    RtLine("    add ebx, 4");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    cmp esi, 0");
    RtLine("    jne rt_cat_b_ok");
    RtLine("    push str_empty");
    RtLine("    pop esi");
    RtLine("rt_cat_b_ok:");
    RtLine("    push edi");
    RtLine("    call _lstrlenA@4");
    RtLine("    mov ebx, eax");
    RtLine("    push esi");
    RtLine("    call _lstrlenA@4");
    RtLine("    add eax, ebx");
    RtLine("    add eax, 1");
    RtLine("    mov ebx, eax");
    RtLine("    push eax");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push ebx");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov ebx, eax");
    RtLine("    push edi");
    RtLine("    push ebx");
    RtLine("    call _lstrcpyA@8");
    RtLine("    push esi");
    RtLine("    push ebx");
    RtLine("    call _lstrcatA@8");
    RtLine("    mov eax, ebx");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 8");
    RtLine("_rt_Left:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    cmp edi, 0");
    RtLine("    jne rt_left_s_ok");
    RtLine("    push str_empty");
    RtLine("    pop edi");
    RtLine("rt_left_s_ok:");
    RtLine("    add ebx, 4");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    cmp esi, 0");
    RtLine("    jge rt_left_n_ok");
    RtLine("    mov esi, 0");
    RtLine("rt_left_n_ok:");
    RtLine("    push edi");
    RtLine("    call _lstrlenA@4");
    RtLine("    cmp esi, eax");
    RtLine("    jle rt_left_count_ok");
    RtLine("    mov esi, eax");
    RtLine("rt_left_count_ok:");
    RtLine("    mov eax, esi");
    RtLine("    add eax, 1");
    RtLine("    push eax");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    pop ecx");
    RtLine("    push ecx");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov ebx, eax");
    RtLine("    mov edx, eax");
    RtLine("rt_left_loop:");
    RtLine("    cmp esi, 0");
    RtLine("    je rt_left_end");
    RtLine("    movzx eax, " + "[" + "edi" + "]");
    RtLine("    mov " + "[" + "edx" + "]" + ", al");
    RtLine("    add edi, 1");
    RtLine("    add edx, 1");
    RtLine("    sub esi, 1");
    RtLine("    jmp rt_left_loop");
    RtLine("rt_left_end:");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "edx" + "]" + ", al");
    RtLine("    mov eax, ebx");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 8");
    RtLine("_rt_Mid:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    cmp edi, 0");
    RtLine("    jne rt_mid_s_ok");
    RtLine("    push str_empty");
    RtLine("    pop edi");
    RtLine("rt_mid_s_ok:");
    RtLine("    add ebx, 4");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    sub esi, 1");
    RtLine("    cmp esi, 0");
    RtLine("    jge rt_mid_start_ok");
    RtLine("    mov esi, 0");
    RtLine("rt_mid_start_ok:");
    RtLine("    add ebx, 4");
    RtLine("    mov edx, " + "[" + "ebx" + "]");
    RtLine("    push edx");
    RtLine("    push edi");
    RtLine("    call _lstrlenA@4");
    RtLine("    pop edx");
    RtLine("    sub eax, esi");
    RtLine("    cmp eax, 0");
    RtLine("    jge rt_mid_rem_ok");
    RtLine("    mov eax, 0");
    RtLine("rt_mid_rem_ok:");
    RtLine("    cmp edx, 0");
    RtLine("    jl rt_mid_count_ok");
    RtLine("    cmp edx, eax");
    RtLine("    jle rt_mid_use_len");
    RtLine("rt_mid_count_ok:");
    RtLine("    mov edx, eax");
    RtLine("rt_mid_use_len:");
    RtLine("    add edi, esi");
    RtLine("    mov esi, edx");
    RtLine("    mov eax, esi");
    RtLine("    add eax, 1");
    RtLine("    push eax");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    pop ecx");
    RtLine("    push ecx");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov ebx, eax");
    RtLine("    mov edx, eax");
    RtLine("rt_mid_loop:");
    RtLine("    cmp esi, 0");
    RtLine("    je rt_mid_end");
    RtLine("    movzx eax, " + "[" + "edi" + "]");
    RtLine("    mov " + "[" + "edx" + "]" + ", al");
    RtLine("    add edi, 1");
    RtLine("    add edx, 1");
    RtLine("    sub esi, 1");
    RtLine("    jmp rt_mid_loop");
    RtLine("rt_mid_end:");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "edx" + "]" + ", al");
    RtLine("    mov eax, ebx");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 12");
    SbAppendStr(gSbData, "    rt_crlf db 13, 10");
    SbAppendCRLF(gSbData);
    RtLine("_rt_Str:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push 16");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov edi, eax");
    RtLine("    mov ebx, eax");
    RtLine("    add ebx, 15");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "ebx" + "]" + ", al");
    RtLine("    sub ebx, 1");
    RtLine("    mov eax, esi");
    RtLine("    cmp eax, 0");
    RtLine("    jge rt_str_pos");
    RtLine("    xor edx, edx");
    RtLine("    sub edx, eax");
    RtLine("    mov eax, edx");
    RtLine("    push 1");
    RtLine("    jmp rt_str_go");
    RtLine("rt_str_pos:");
    RtLine("    push 0");
    RtLine("rt_str_go:");
    RtLine("rt_str_dig:");
    RtLine("    mov ecx, 10");
    RtLine("    xor edx, edx");
    RtLine("    div ecx");
    RtLine("    add edx, 48");
    RtLine("    mov " + "[" + "ebx" + "]" + ", dl");
    RtLine("    sub ebx, 1");
    RtLine("    cmp eax, 0");
    RtLine("    jne rt_str_dig");
    RtLine("    pop ecx");
    RtLine("    cmp ecx, 0");
    RtLine("    je rt_str_nosign");
    RtLine("    mov eax, 45");
    RtLine("    mov " + "[" + "ebx" + "]" + ", al");
    RtLine("    sub ebx, 1");
    RtLine("rt_str_nosign:");
    RtLine("    add ebx, 1");
    RtLine("    mov eax, ebx");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Hex:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push 12");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov edi, eax");
    RtLine("    mov ebx, eax");
    RtLine("    add ebx, 11");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "ebx" + "]" + ", al");
    RtLine("    sub ebx, 1");
    RtLine("    mov eax, esi");
    RtLine("rt_hex_dig:");
    RtLine("    mov edx, eax");
    RtLine("    and edx, 15");
    RtLine("    cmp edx, 10");
    RtLine("    jl rt_hex_dec");
    RtLine("    add edx, 55");
    RtLine("    jmp rt_hex_store");
    RtLine("rt_hex_dec:");
    RtLine("    add edx, 48");
    RtLine("rt_hex_store:");
    RtLine("    mov " + "[" + "ebx" + "]" + ", dl");
    RtLine("    sub ebx, 1");
    RtLine("    shr eax, 4");
    RtLine("    cmp eax, 0");
    RtLine("    jne rt_hex_dig");
    RtLine("    add ebx, 1");
    RtLine("    mov eax, ebx");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Print:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    sub esp, 8");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push -11");
    RtLine("    call _GetStdHandle@4");
    RtLine("    mov ebx, eax");
    RtLine("    mov esi, ebp");
    RtLine("    add esi, 8");
    RtLine("    mov eax, " + "[" + "esi" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_print_nl");
    RtLine("    mov esi, eax");
    RtLine("    push esi");
    RtLine("    call _lstrlenA@4");
    RtLine("    mov edx, ebp");
    RtLine("    sub edx, 4");
    RtLine("    push 0");
    RtLine("    push edx");
    RtLine("    push eax");
    RtLine("    push esi");
    RtLine("    push ebx");
    RtLine("    call _WriteFile@20");
    RtLine("rt_print_nl:");
    RtLine("    mov edx, ebp");
    RtLine("    sub edx, 4");
    RtLine("    push 0");
    RtLine("    push edx");
    RtLine("    push 2");
    RtLine("    push rt_crlf");
    RtLine("    push ebx");
    RtLine("    call _WriteFile@20");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Val:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    xor eax, eax");
    RtLine("    mov edx, 0");
    RtLine("    cmp esi, 0");
    RtLine("    je rt_val_done");
    RtLine("rt_val_sp:");
    RtLine("    movzx ecx, " + "[" + "esi" + "]");
    RtLine("    cmp ecx, 32");
    RtLine("    jne rt_val_sign");
    RtLine("    add esi, 1");
    RtLine("    jmp rt_val_sp");
    RtLine("rt_val_sign:");
    RtLine("    cmp ecx, 45");
    RtLine("    jne rt_val_plus");
    RtLine("    mov edx, 1");
    RtLine("    add esi, 1");
    RtLine("    jmp rt_val_dig");
    RtLine("rt_val_plus:");
    RtLine("    cmp ecx, 43");
    RtLine("    jne rt_val_dig");
    RtLine("    add esi, 1");
    RtLine("rt_val_dig:");
    RtLine("    movzx ecx, " + "[" + "esi" + "]");
    RtLine("    cmp ecx, 48");
    RtLine("    jl rt_val_end");
    RtLine("    cmp ecx, 57");
    RtLine("    jg rt_val_end");
    RtLine("    sub ecx, 48");
    RtLine("    mov ebx, 10");
    RtLine("    imul eax, ebx");
    RtLine("    add eax, ecx");
    RtLine("    add esi, 1");
    RtLine("    jmp rt_val_dig");
    RtLine("rt_val_end:");
    RtLine("    cmp edx, 0");
    RtLine("    je rt_val_done");
    RtLine("    neg eax");
    RtLine("rt_val_done:");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Input:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    sub esp, 8");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push 256");
    RtLine("    push 0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov edi, eax");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_input_fail");
    RtLine("    push -10");
    RtLine("    call _GetStdHandle@4");
    RtLine("    mov ebx, eax");
    RtLine("    mov esi, 0");
    RtLine("rt_input_loop:");
    RtLine("    cmp esi, 255");
    RtLine("    jge rt_input_done");
    RtLine("    mov edx, ebp");
    RtLine("    sub edx, 4");
    RtLine("    mov ecx, ebp");
    RtLine("    sub ecx, 8");
    RtLine("    push 0");
    RtLine("    push edx");
    RtLine("    push 1");
    RtLine("    push ecx");
    RtLine("    push ebx");
    RtLine("    call _ReadFile@20");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_input_done");
    RtLine("    mov edx, ebp");
    RtLine("    sub edx, 4");
    RtLine("    mov eax, " + "[" + "edx" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_input_done");
    RtLine("    mov edx, ebp");
    RtLine("    sub edx, 8");
    RtLine("    movzx eax, " + "[" + "edx" + "]");
    RtLine("    cmp eax, 13");
    RtLine("    je rt_input_loop");
    RtLine("    cmp eax, 10");
    RtLine("    je rt_input_done");
    RtLine("    mov ecx, edi");
    RtLine("    add ecx, esi");
    RtLine("    mov " + "[" + "ecx" + "]" + ", al");
    RtLine("    add esi, 1");
    RtLine("    jmp rt_input_loop");
    RtLine("rt_input_done:");
    RtLine("    mov ecx, edi");
    RtLine("    add ecx, esi");
    RtLine("    mov eax, 0");
    RtLine("    mov " + "[" + "ecx" + "]" + ", al");
    RtLine("    mov eax, edi");
    RtLine("    jmp rt_input_ret");
    RtLine("rt_input_fail:");
    RtLine("    mov eax, 0");
    RtLine("rt_input_ret:");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret");
  }

  function EnsureHostRt() {
    if (gUseHostRt !== 0) return;
    gUseHostRt = 1;
    EnsureStringRt();
    if (InStr(1, gApiExternLines, "extern _GetProcessHeap@0" + Chr$(CH_CR)) === 0) {
      gApiExternLines = gApiExternLines + "extern _GetProcessHeap@0" + Chr$(CH_CR) + Chr$(CH_NL);
    }
    if (InStr(1, gApiExternLines, "extern _HeapAlloc@12" + Chr$(CH_CR)) === 0) {
      gApiExternLines = gApiExternLines + "extern _HeapAlloc@12" + Chr$(CH_CR) + Chr$(CH_NL);
    }
    if (InStr(1, gApiExternLines, "extern _HeapFree@12" + Chr$(CH_CR)) === 0) {
      gApiExternLines = gApiExternLines + "extern _HeapFree@12" + Chr$(CH_CR) + Chr$(CH_NL);
    }
    if (InStr(1, gApiExternLines, "extern _lstrlenA@4" + Chr$(CH_CR)) === 0) {
      gApiExternLines = gApiExternLines + "extern _lstrlenA@4" + Chr$(CH_CR) + Chr$(CH_NL);
    }
    if (InStr(1, gApiExternLines, "extern _lstrcpyA@8" + Chr$(CH_CR)) === 0) {
      gApiExternLines = gApiExternLines + "extern _lstrcpyA@8" + Chr$(CH_CR) + Chr$(CH_NL);
    }
    RtLine("_rt_Malloc:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    push eax");
    RtLine("    push 0");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Calloc:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    push eax");
    RtLine("    push 8");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Free:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_free_done");
    RtLine("    push eax");
    RtLine("    push 0");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push eax");
    RtLine("    call _HeapFree@12");
    RtLine("rt_free_done:");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_Memcpy:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    mov ecx, " + "[" + "ebx" + "]");
    RtLine("rt_memcpy_loop:");
    RtLine("    cmp ecx, 0");
    RtLine("    je rt_memcpy_done");
    RtLine("    movzx eax, " + "[" + "esi" + "]");
    RtLine("    mov " + "[" + "edi" + "]" + ", al");
    RtLine("    add esi, 1");
    RtLine("    add edi, 1");
    RtLine("    sub ecx, 1");
    RtLine("    jmp rt_memcpy_loop");
    RtLine("rt_memcpy_done:");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 12");
    RtLine("_rt_FillMemory:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    mov ecx, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    movzx eax, " + "[" + "ebx" + "]");
    RtLine("rt_fill_loop:");
    RtLine("    cmp ecx, 0");
    RtLine("    je rt_fill_done");
    RtLine("    mov " + "[" + "edi" + "]" + ", al");
    RtLine("    add edi, 1");
    RtLine("    sub ecx, 1");
    RtLine("    jmp rt_fill_loop");
    RtLine("rt_fill_done:");
    RtLine("    pop edi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 12");
    RtLine("_rt_MakeStr:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    cmp esi, 0");
    RtLine("    jne rt_makestr_ok");
    RtLine("    push str_empty");
    RtLine("    pop eax");
    RtLine("    jmp rt_makestr_done");
    RtLine("rt_makestr_ok:");
    RtLine("    push esi");
    RtLine("    call _lstrlenA@4");
    RtLine("    add eax, 1");
    RtLine("    mov ebx, eax");
    RtLine("    push eax");
    RtLine("    push 0");
    RtLine("    call _GetProcessHeap@0");
    RtLine("    push eax");
    RtLine("    call _HeapAlloc@12");
    RtLine("    mov edi, eax");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    call _lstrcpyA@8");
    RtLine("    mov eax, edi");
    RtLine("rt_makestr_done:");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 4");
    RtLine("_rt_InStr:");
    RtLine("    push ebp");
    RtLine("    mov ebp, esp");
    RtLine("    push ebx");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov ebx, ebp");
    RtLine("    add ebx, 8");
    RtLine("    mov eax, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    mov esi, " + "[" + "ebx" + "]");
    RtLine("    add ebx, 4");
    RtLine("    mov edi, " + "[" + "ebx" + "]");
    RtLine("    cmp esi, 0");
    RtLine("    je rt_instr_zero");
    RtLine("    cmp edi, 0");
    RtLine("    je rt_instr_zero");
    RtLine("    cmp eax, 1");
    RtLine("    jge rt_instr_start_ok");
    RtLine("    mov eax, 1");
    RtLine("rt_instr_start_ok:");
    RtLine("    sub eax, 1");
    RtLine("    add esi, eax");
    RtLine("    mov ebx, eax");
    RtLine("rt_instr_outer:");
    RtLine("    movzx eax, " + "[" + "esi" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_instr_zero");
    RtLine("    push esi");
    RtLine("    push edi");
    RtLine("    mov edx, edi");
    RtLine("rt_instr_inner:");
    RtLine("    movzx eax, " + "[" + "edx" + "]");
    RtLine("    cmp eax, 0");
    RtLine("    je rt_instr_found");
    RtLine("    movzx ecx, " + "[" + "esi" + "]");
    RtLine("    cmp ecx, 0");
    RtLine("    je rt_instr_next");
    RtLine("    cmp eax, ecx");
    RtLine("    jne rt_instr_next");
    RtLine("    add esi, 1");
    RtLine("    add edx, 1");
    RtLine("    jmp rt_instr_inner");
    RtLine("rt_instr_next:");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    add esi, 1");
    RtLine("    add ebx, 1");
    RtLine("    jmp rt_instr_outer");
    RtLine("rt_instr_found:");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    mov eax, ebx");
    RtLine("    add eax, 1");
    RtLine("    jmp rt_instr_done");
    RtLine("rt_instr_zero:");
    RtLine("    mov eax, 0");
    RtLine("rt_instr_done:");
    RtLine("    pop edi");
    RtLine("    pop esi");
    RtLine("    pop ebx");
    RtLine("    mov esp, ebp");
    RtLine("    pop ebp");
    RtLine("    ret 12");
  }

  // ===== 05-lexer.js — abcLexer.abp（式の文字列 → トークン列）=====
  // トークンと AST が使う文字列プール gPool もここに置く

  const TK_EOF = 0, TK_NUM = 1, TK_IDENT = 2, TK_STR = 3, TK_PLUS = 4, TK_MINUS = 5, TK_STAR = 6, TK_SLASH = 7,
    TK_BSLASH = 8, TK_EQ = 9, TK_NE = 10, TK_LT = 11, TK_GT = 12, TK_LE = 13, TK_GE = 14, TK_LPAREN = 15,
    TK_RPAREN = 16, TK_LBRACK = 17, TK_RBRACK = 18, TK_COMMA = 19, TK_DOT = 20, TK_ARROW = 21, TK_AND = 22,
    TK_OR = 23, TK_XOR = 24, TK_MOD = 25, TK_IF = 26, TK_THEN = 27, TK_ELSE = 28, TK_ELSEIF = 29, TK_END = 30,
    TK_DIM = 31, TK_CONST = 32, TK_TYPE = 33, TK_TYPEDEF = 34, TK_SUB = 35, TK_FUNCTION = 36, TK_WHILE = 37,
    TK_WEND = 38, TK_FOR = 39, TK_NEXT = 40, TK_DO = 41, TK_LOOP = 42, TK_UNTIL = 43, TK_SELECT = 44,
    TK_CASE = 45, TK_EXIT = 46, TK_PRINT = 47, TK_INPUT = 48, TK_AS = 49, TK_BYREF = 50, TK_BYVAL = 51,
    TK_TO = 52, TK_STEP = 53, TK_VARPTR = 54, TK_ADDRESSOF = 55, TK_SIZEOF = 56, TK_EOL = 57;

  const MAX_AST = 1024;
  const MAX_POOL = 512;
  const AST_NIL = -1;

  // トークン（元は malloc した TTok の配列）
  let gTok = [];
  let gNTok = 0;
  let gTokPos = 0;

  // 文字列プール（識別子・リテラルの中身）
  const gPool = strs(MAX_POOL);
  let gNPool = 0;

  // AST（元は TAst の固定配列）
  const gAst = [];
  for (let i = 0; i < MAX_AST; i++) gAst.push({ Kind: 0, Op: 0, A: 0, B: 0, C: 0, D: 0, IVal: 0, SIdx: 0, Flags: 0 });
  let gNAst = 0;
  let gParseCondMode = 0;

  const LexIsIdentStart = c => (IsAlphabet(c) || c === CH_UNDER ? 1 : 0);
  const LexIsIdentChar = c => (LexIsIdentStart(c) || IsDigit(c) || c === CH_DOLLAR ? 1 : 0);

  function PoolAdd(s) {
    if (gNPool >= MAX_POOL) {
      Print("string pool overflow");
      return -1;
    }
    gPool[gNPool] = s;
    return gNPool++;
  }

  function TokFree() {
    gTok = [];
    gNTok = 0;
    gTokPos = 0;
  }

  // IDENT / STR だけ gPool にも入れて SIdx を付ける
  function TokPush(kind, s, iVal) {
    let sIdx = -1;
    if (kind === TK_IDENT || kind === TK_STR) {
      sIdx = PoolAdd(s);
      if (sIdx < 0) return 0;
    }
    gTok[gNTok] = { Kind: kind, SIdx: sIdx, IVal: iVal, Str: s };
    gNTok++;
    return 1;
  }

  const KEYWORDS = {
    and: TK_AND, or: TK_OR, xor: TK_XOR, mod: TK_MOD, if: TK_IF, then: TK_THEN, elseif: TK_ELSEIF, else: TK_ELSE,
    end: TK_END, dim: TK_DIM, const: TK_CONST, typedef: TK_TYPEDEF, type: TK_TYPE, sub: TK_SUB,
    function: TK_FUNCTION, while: TK_WHILE, wend: TK_WEND, for: TK_FOR, next: TK_NEXT, do: TK_DO, loop: TK_LOOP,
    until: TK_UNTIL, select: TK_SELECT, case: TK_CASE, exit: TK_EXIT, print: TK_PRINT, input: TK_INPUT, as: TK_AS,
    byref: TK_BYREF, byval: TK_BYVAL, to: TK_TO, step: TK_STEP, varptr: TK_VARPTR, addressof: TK_ADDRESSOF,
    sizeof: TK_SIZEOF,
  };
  function LexKeywordKind(name) {
    const n = Lower$(name);
    return Object.prototype.hasOwnProperty.call(KEYWORDS, n) ? KEYWORDS[n] : TK_IDENT;
  }

  // 戻り値 { ok, pos, val }（元は ByRef pos / outVal）
  function LexParseNum(p, n, pos) {
    let i = pos, v = 0;
    const start = i;
    if (i + 1 < n && p.charCodeAt(i) === CH_AMP && (p.charCodeAt(i + 1) === CH_H || p.charCodeAt(i + 1) === CH_LH)) {
      i += 2;
      if (i >= n) return { ok: 0, pos, val: 0 };
      while (i < n) {
        const c = p.charCodeAt(i);
        if (IsDigit(c)) v = (Math.imul(v, 16) + (c - CH_0)) | 0;
        else if (IsUpper(c) && c <= CH_F) v = (Math.imul(v, 16) + (c - CH_A + 10)) | 0;
        else if (IsLower(c) && c <= CH_LF) v = (Math.imul(v, 16) + (c - CH_LA + 10)) | 0;
        else break;
        i++;
      }
      if (i === start + 2) return { ok: 0, pos, val: 0 };
      return { ok: 1, pos: i, val: v };
    }
    if (i >= n || !IsDigit(p.charCodeAt(i))) return { ok: 0, pos, val: 0 };
    while (i < n) {
      const c = p.charCodeAt(i);
      if (!IsDigit(c)) break;
      v = (Math.imul(v, 10) + (c - CH_0)) | 0;
      i++;
    }
    return { ok: 1, pos: i, val: v };
  }

  const SYM1 = {
    [CH_STAR]: [TK_STAR, "*"], [CH_SLASH]: [TK_SLASH, "/"], [CH_BSLASH]: [TK_BSLASH, "\\"], [CH_EQ]: [TK_EQ, "="],
    [CH_LPAREN]: [TK_LPAREN, "("], [CH_RPAREN]: [TK_RPAREN, ")"], [CH_LBRACK]: [TK_LBRACK, "["],
    [CH_RBRACK]: [TK_RBRACK, "]"], [CH_COMMA]: [TK_COMMA, ","], [CH_DOT]: [TK_DOT, "."], [CH_PLUS]: [TK_PLUS, "+"],
  };

  // 式の文字列をトークンにする。うまくいけば 1
  function LexExpr(expr) {
    const e = Trim$(expr);
    gNTok = 0;
    gTokPos = 0;
    gNPool = 0;
    gNAst = 0;
    gTok = [];
    const n = e.length;
    if (n === 0) {
      Print("empty expression");
      return 0;
    }
    const at = i => (i < n ? e.charCodeAt(i) : 0);
    let i = 0;
    while (i < n) {
      const c = e.charCodeAt(i);
      if (c === CH_SP || c === CH_TAB) {
        i++;
      } else if (c === CH_MINUS && at(i + 1) === CH_GREATER) {
        if (!TokPush(TK_ARROW, "->", 0)) return 0;
        i += 2;
      } else if (c === CH_MINUS) {
        if (!TokPush(TK_MINUS, "-", 0)) return 0;
        i++;
      } else if (Object.prototype.hasOwnProperty.call(SYM1, c)) {
        if (!TokPush(SYM1[c][0], SYM1[c][1], 0)) return 0;
        i++;
      } else if (c === CH_LESS) {
        if (at(i + 1) === CH_GREATER) { if (!TokPush(TK_NE, "<>", 0)) return 0; i += 2; }
        else if (at(i + 1) === CH_EQ) { if (!TokPush(TK_LE, "<=", 0)) return 0; i += 2; }
        else { if (!TokPush(TK_LT, "<", 0)) return 0; i++; }
      } else if (c === CH_GREATER) {
        if (at(i + 1) === CH_EQ) { if (!TokPush(TK_GE, ">=", 0)) return 0; i += 2; }
        else { if (!TokPush(TK_GT, ">", 0)) return 0; i++; }
      } else if (c === CH_AMP && (at(i + 1) === CH_H || at(i + 1) === CH_LH)) {
        const r = LexParseNum(e, n, i);
        if (!r.ok) { Print("bad hex number"); return 0; }
        i = r.pos;
        if (!TokPush(TK_NUM, "", r.val)) return 0;
      } else if (IsDigit(c)) {
        const r = LexParseNum(e, n, i);
        if (!r.ok) { Print("bad number"); return 0; }
        i = r.pos;
        if (!TokPush(TK_NUM, "", r.val)) return 0;
      } else if (c === CH_DQUOTE) {
        // VB と同じく "..." の中の "" は " 1 文字
        i++;
        let lit = "";
        let closed = 0;
        while (i < n) {
          if (e.charCodeAt(i) === CH_DQUOTE) {
            if (at(i + 1) === CH_DQUOTE) {
              if (lit.length >= 511) { Print("string literal too long"); return 0; }
              lit += '"';
              i += 2;
            } else {
              i++;
              closed = 1;
              break;
            }
          } else {
            if (lit.length >= 511) { Print("string literal too long"); return 0; }
            lit += e[i];
            i++;
          }
        }
        if (!closed) { Print("unterminated string"); return 0; }
        if (!TokPush(TK_STR, cstr(lit), 0)) return 0;
      } else if (LexIsIdentStart(c)) {
        const start = i;
        i++;
        while (i < n && LexIsIdentChar(e.charCodeAt(i))) i++;
        const name = Mid$(e, start + 1, i - start);
        if (!TokPush(LexKeywordKind(name), name, 0)) return 0;
      } else {
        Print("bad token near: " + Mid$(e, i + 1, 8));
        return 0;
      }
    }
    if (!TokPush(TK_EOF, "", 0)) return 0;
    gTokPos = 0;
    return 1;
  }

  // ===== 06-parser.js — abcParser.abp（トークン → AST）=====
  // 失敗は -1 を返す（元のとおり）

  const NK_NUM = 1, NK_IDENT = 2, NK_STR = 3, NK_BIN = 4, NK_UNARY = 5, NK_CALL = 6, NK_INDEX = 7, NK_MEMBER = 8,
    NK_VARPTR = 9, NK_SIZEOF = 10, NK_CMP = 11, NK_LOGOR = 12, NK_LOGAND = 13, NK_ARG = 14, NK_ADDRESSOF = 15;

  const OP_ADD = 1, OP_SUB = 2, OP_MUL = 3, OP_DIV = 4, OP_MOD = 5, OP_AND = 6, OP_OR = 7, OP_XOR = 8, OP_NEG = 9,
    OP_EQ = 10, OP_NE = 11, OP_LT = 12, OP_GT = 13, OP_LE = 14, OP_GE = 15, OP_DOT = 16, OP_ARROW = 17;

  function AstNew(kind) {
    if (gNAst >= MAX_AST) {
      Print("AST overflow");
      return -1;
    }
    const a = gAst[gNAst];
    a.Kind = kind;
    a.Op = 0;
    a.A = AST_NIL;
    a.B = AST_NIL;
    a.C = AST_NIL;
    a.D = AST_NIL;
    a.IVal = 0;
    a.SIdx = -1;
    a.Flags = 0;
    return gNAst++;
  }

  const TokPeek = () => (gTokPos >= gNTok ? TK_EOF : gTok[gTokPos].Kind);
  function TokTake() {
    const k = TokPeek();
    if (gTokPos < gNTok) gTokPos++;
    return k;
  }
  function TokExpect(kind) {
    if (TokPeek() !== kind) return 0;
    TokTake();
    return 1;
  }

  const ParseExpr = () => ParseBitOr();
  const ParseCondExpr = () => ParseLogOr();

  // 左結合の 2 項演算: while (トークンが tk) left = node(left, sub())
  function binaryLoop(sub, matches, make) {
    let left = sub();
    if (left < 0) return -1;
    while (matches(TokPeek())) {
      const k = TokTake();
      const right = sub();
      if (right < 0) return -1;
      const ni = AstNew(make.kind);
      if (ni < 0) return -1;
      gAst[ni].Op = make.op(k);
      gAst[ni].A = left;
      gAst[ni].B = right;
      left = ni;
    }
    return left;
  }

  // 条件の中の And / Or は論理演算（ビット演算にしない）
  const ParseLogOr = () => binaryLoop(ParseLogAnd, k => k === TK_OR, { kind: NK_LOGOR, op: () => 0 });
  const ParseLogAnd = () => binaryLoop(ParseCmp, k => k === TK_AND, { kind: NK_LOGAND, op: () => 0 });

  const CMP_OPS = { [TK_EQ]: OP_EQ, [TK_NE]: OP_NE, [TK_LT]: OP_LT, [TK_GT]: OP_GT, [TK_LE]: OP_LE, [TK_GE]: OP_GE };
  function ParseCmp() {
    const left = ParseExprNoLog();
    if (left < 0) return -1;
    const k = TokPeek();
    if (!Object.prototype.hasOwnProperty.call(CMP_OPS, k)) return left;
    TokTake();
    const right = ParseExprNoLog();
    if (right < 0) return -1;
    const ni = AstNew(NK_CMP);
    if (ni < 0) return -1;
    gAst[ni].Op = CMP_OPS[k];
    gAst[ni].A = left;
    gAst[ni].B = right;
    return ni;
  }

  // 条件の比較の両辺: And / Or は論理演算として残し、Xor だけ値の演算としてここで扱う
  const ParseExprNoLog = () => binaryLoop(ParseAdd, k => k === TK_XOR, { kind: NK_BIN, op: () => OP_XOR });
  const ParseBitOr = () => binaryLoop(ParseBitXor, k => k === TK_OR, { kind: NK_BIN, op: () => OP_OR });
  const ParseBitXor = () => binaryLoop(ParseBitAnd, k => k === TK_XOR, { kind: NK_BIN, op: () => OP_XOR });
  const ParseBitAnd = () => binaryLoop(ParseAdd, k => k === TK_AND, { kind: NK_BIN, op: () => OP_AND });
  const ParseAdd = () => binaryLoop(ParseMul, k => k === TK_PLUS || k === TK_MINUS,
    { kind: NK_BIN, op: k => (k === TK_PLUS ? OP_ADD : OP_SUB) });
  const ParseMul = () => binaryLoop(ParseUnary, k => k === TK_STAR || k === TK_BSLASH || k === TK_SLASH || k === TK_MOD,
    { kind: NK_BIN, op: k => (k === TK_STAR ? OP_MUL : k === TK_MOD ? OP_MOD : OP_DIV) });

  function ParseUnary() {
    // 引数の頭の ByVal / ByRef は読み飛ばす（Call 文の SplitArgs 経由で GenArith("ByVal NULL") が来る）
    while (TokPeek() === TK_BYVAL || TokPeek() === TK_BYREF) TokTake();
    if (TokPeek() === TK_MINUS) {
      TokTake();
      const child = ParseUnary();
      if (child < 0) return -1;
      const ni = AstNew(NK_UNARY);
      if (ni < 0) return -1;
      gAst[ni].Op = OP_NEG;
      gAst[ni].A = child;
      return ni;
    }
    return ParsePostfix();
  }

  // 引数の並び（NK_ARG の連結リスト）。引数なしは AST_NIL、失敗は -2
  function ParseArgList() {
    let head = AST_NIL, tail = AST_NIL;
    if (TokPeek() === TK_RPAREN) return AST_NIL;
    while (TokPeek() !== TK_EOF) {
      while (TokPeek() === TK_BYVAL || TokPeek() === TK_BYREF) TokTake();
      const arg = ParseExpr();
      if (arg < 0) return -2;
      const ni = AstNew(NK_ARG);
      if (ni < 0) return -2;
      gAst[ni].A = arg;
      gAst[ni].B = AST_NIL;
      if (head === AST_NIL) head = ni;
      else gAst[tail].B = ni;
      tail = ni;
      if (TokPeek() !== TK_COMMA) break;
      TokTake();
    }
    return head;
  }

  // ( 名前 ) の形の VarPtr 以外の組み込み: AddressOf(名前) / SizeOf(名前)
  function parseNameCall(kind, word) {
    TokTake();
    if (!TokExpect(TK_LPAREN)) { Print(word + " needs ("); return -1; }
    if (TokPeek() !== TK_IDENT) {
      Print(kind === NK_ADDRESSOF ? "AddressOf needs procedure name" : "SizeOf needs name");
      return -1;
    }
    const ni = AstNew(kind);
    if (ni < 0) return -1;
    gAst[ni].SIdx = gTok[gTokPos].SIdx;
    TokTake();
    if (!TokExpect(TK_RPAREN)) { Print(word + " needs )"); return -1; }
    return ni;
  }

  function ParsePostfix() {
    if (TokPeek() === TK_LPAREN) {
      TokTake();
      const child = gParseCondMode !== 0 ? ParseCondExpr() : ParseExpr();
      if (child < 0) return -1;
      if (!TokExpect(TK_RPAREN)) { Print("expected )"); return -1; }
      return child;
    }
    if (TokPeek() === TK_NUM) {
      const ni = AstNew(NK_NUM);
      if (ni < 0) return -1;
      gAst[ni].IVal = gTok[gTokPos].IVal;
      TokTake();
      return ni;
    }
    if (TokPeek() === TK_STR) {
      const ni = AstNew(NK_STR);
      if (ni < 0) return -1;
      gAst[ni].SIdx = gTok[gTokPos].SIdx;
      TokTake();
      return ni;
    }
    if (TokPeek() === TK_VARPTR) {
      TokTake();
      if (!TokExpect(TK_LPAREN)) { Print("VarPtr needs ("); return -1; }
      const child = ParseExpr();
      if (child < 0) return -1;
      if (!TokExpect(TK_RPAREN)) { Print("VarPtr needs )"); return -1; }
      const ni = AstNew(NK_VARPTR);
      if (ni < 0) return -1;
      gAst[ni].A = child;
      return ni;
    }
    if (TokPeek() === TK_ADDRESSOF) return parseNameCall(NK_ADDRESSOF, "AddressOf");
    if (TokPeek() === TK_SIZEOF) return parseNameCall(NK_SIZEOF, "SizeOf");

    if (TokPeek() !== TK_IDENT) {
      Print("expected expression");
      return -1;
    }
    const sIdx = gTok[gTokPos].SIdx;
    TokTake();

    // 呼び出し / 添字 / メンバー
    let ni = AstNew(NK_IDENT);
    if (ni < 0) return -1;
    gAst[ni].SIdx = sIdx;

    let k = TokPeek();
    while (k === TK_LPAREN || k === TK_LBRACK || k === TK_DOT || k === TK_ARROW) {
      if (k === TK_LPAREN) {
        TokTake();
        const args = ParseArgList();
        if (args < -1) return -1;
        if (!TokExpect(TK_RPAREN)) { Print("expected )"); return -1; }
        const child = AstNew(NK_CALL);
        if (child < 0) return -1;
        gAst[child].SIdx = gAst[ni].SIdx;
        gAst[child].A = args;
        ni = child;
      } else if (k === TK_LBRACK) {
        TokTake();
        const idx = ParseExpr();
        if (idx < 0) return -1;
        if (!TokExpect(TK_RBRACK)) { Print("expected ]"); return -1; }
        const child = AstNew(NK_INDEX);
        if (child < 0) return -1;
        gAst[child].A = ni;
        gAst[child].B = idx;
        ni = child;
      } else {
        const opKind = TokTake();
        if (TokPeek() !== TK_IDENT) { Print("expected field name"); return -1; }
        const fieldIdx = gTok[gTokPos].SIdx;
        TokTake();
        const child = AstNew(NK_MEMBER);
        if (child < 0) return -1;
        gAst[child].Op = opKind === TK_ARROW ? OP_ARROW : OP_DOT;
        gAst[child].A = ni;
        gAst[child].SIdx = fieldIdx;
        ni = child;
      }
      k = TokPeek();
    }

    // expr As Type / expr As *Type（値はそのまま、型の名前だけ読み飛ばす）
    if (TokPeek() === TK_AS) {
      TokTake();
      if (TokPeek() === TK_STAR) TokTake();
      if (TokPeek() !== TK_IDENT) { Print("expected type after As"); return -1; }
      TokTake();
    }
    return ni;
  }

  // ===== 07-emit.js — abcEmit.abp（AST → asm）=====
  // 式の値は eax に置く。失敗は 0 を返す（元のとおり）

  const STRING_FUNCS = ["chr$", "left$", "mid$", "right$", "str$", "hex$", "lower$", "trim$", "makestr"];

  function AstIsString(ni) {
    if (ni < 0) return 0;
    const a = gAst[ni];
    if (a.Kind === NK_STR) return 1;
    if (a.Kind === NK_BIN && a.Op === OP_ADD) {
      return AstIsString(a.A) || AstIsString(a.B) ? 1 : 0;
    }
    if (a.Kind === NK_CALL) {
      const name = Lower$(gPool[a.SIdx]);
      // 名前が $ で終わる関数は String を返す（VB の習慣）
      if (name.length > 0 && Asc(Mid$(name, name.length, 1)) === CH_DOLLAR) return 1;
      if (STRING_FUNCS.indexOf(name) >= 0) return 1;
      const idx = FindVar(gPool[a.SIdx]);
      return idx >= 0 ? gVarIsStr[idx] : 0;
    }
    if (a.Kind === NK_IDENT) {
      const idx = FindVar(gPool[a.SIdx]);
      return idx >= 0 ? gVarIsStr[idx] : 0;
    }
    if (a.Kind === NK_INDEX) {
      const base = a.A;
      if (gAst[base].Kind === NK_IDENT) {
        const idx = FindVar(gPool[gAst[base].SIdx]);
        if (idx >= 0) return gVarIsStr[idx];
      }
    }
    return 0;
  }

  function CountArgs(argHead) {
    let n = 0;
    for (let p = argHead; p !== AST_NIL; p = gAst[p].B) n++;
    return n;
  }
  function ArgAt(argHead, index) {
    let i = 0;
    for (let p = argHead; p !== AST_NIL; p = gAst[p].B) {
      if (i === index) return gAst[p].A;
      i++;
    }
    return AST_NIL;
  }

  // メンバーの左辺値 → ebx。大きさは gLValueSize。ident.field / ident[i].field
  function EmitMemberLValue(ni) {
    const base = gAst[ni].A;
    const fieldName = gPool[gAst[ni].SIdx];

    if (gAst[base].Kind === NK_IDENT) {
      const access = gPool[gAst[base].SIdx] + (gAst[ni].Op === OP_ARROW ? "->" : ".") + fieldName;
      const fieldSize = EmitMemberAddr(access);
      if (fieldSize === null) return 0;
      gLValueSize = fieldSize;
      return 1;
    }

    // ptr[i].field / arr[i].field（-> はまだ使えない）
    if (gAst[base].Kind === NK_INDEX) {
      if (gAst[gAst[base].A].Kind !== NK_IDENT) {
        Print("indexed member base must be ident");
        return 0;
      }
      if (gAst[ni].Op === OP_ARROW) {
        Print("indexed member needs . not ->");
        return 0;
      }
      const name = gPool[gAst[gAst[base].A].SIdx];
      const idx = FindVar(name);
      if (idx < 0) {
        Print("undeclared in indexed member: " + name);
        return 0;
      }
      if (gVarTypeIdx[idx] < 0) {
        Print("not a Type for indexed member: " + name);
        return 0;
      }
      if (!EmitExpr(gAst[base].B)) return 0;
      EmitScaleAddBase(idx);
      const fi = FindField(gVarTypeIdx[idx], fieldName);
      if (fi < 0) {
        Print("error: unknown field '" + fieldName + "' in " + name + "[]");
        return 0;
      }
      if (gFieldOff[fi] !== 0) EmitAsmImm("add ebx, ", gFieldOff[fi]);
      gLValueSize = gFieldSize[fi];
      gLastFieldIdx = fi;
      return 1;
    }

    Print("member base must be ident or index");
    return 0;
  }

  // NK_INDEX の左辺値 → ebx。IDENT[i] / member.field[i]（ポインターか配列のフィールド）
  function EmitIndexLValue(ni) {
    const base = gAst[ni].A;

    if (gAst[base].Kind === NK_IDENT) {
      const name = gPool[gAst[base].SIdx];
      const idx = FindVar(name);
      if (idx < 0) {
        Print("ByRef undeclared: " + name);
        return 0;
      }
      if (!EmitExpr(gAst[ni].B)) return 0;
      EmitScaleAddBase(idx);
      gLValueSize = gVarSize[idx];
      return 1;
    }

    // cb.buf[i] / cb->buf[i]（フィールドが *T か配列）
    if (gAst[base].Kind === NK_MEMBER) {
      if (!EmitMemberLValue(base)) return 0;
      const fi = gLastFieldIdx;
      if (fi < 0) {
        Print("ByRef bad index");
        return 0;
      }
      let elemSize;
      if (gFieldIsPtr[fi] !== 0) {
        EmitAsmLoadEbx();
        EmitAsm("mov ebx, eax");
        elemSize = gFieldElemSize[fi];
      } else if (gFieldCount[fi] > 1) {
        elemSize = gFieldElemSize[fi];
      } else {
        Print("cannot index non-array field");
        return 0;
      }
      if (elemSize <= 0) {
        Print("ByRef bad index");
        return 0;
      }
      EmitAsm("push ebx");
      if (!EmitExpr(gAst[ni].B)) return 0;
      if (elemSize > 1) {
        EmitAsm("mov ecx, " + Trim$(Str$(elemSize)));
        EmitAsm("imul eax, ecx");
      }
      EmitAsm("pop ebx");
      EmitAsm("add ebx, eax");
      gLValueSize = elemSize;
      return 1;
    }

    Print("ByRef bad index");
    return 0;
  }

  // 左辺値のアドレス → eax（ByRef の実引数 / VarPtr / メンバーへの代入）。大きさは gLValueSize
  function EmitLValueAddr(ni) {
    if (ni < 0) return 0;
    const kind = gAst[ni].Kind;

    if (kind === NK_IDENT) {
      const name = gPool[gAst[ni].SIdx];
      const idx = FindVar(name);
      if (idx < 0) {
        Print("ByRef undeclared: " + name);
        return 0;
      }
      EmitAddrOfVar(idx);
      gLValueSize = gVarSize[idx];
      EmitAsm("mov eax, ebx");
      return 1;
    }
    if (kind === NK_INDEX) {
      if (!EmitIndexLValue(ni)) return 0;
      EmitAsm("mov eax, ebx");
      return 1;
    }
    if (kind === NK_MEMBER) {
      if (!EmitMemberLValue(ni)) return 0;
      EmitAsm("mov eax, ebx");
      return 1;
    }
    if (kind === NK_CALL) {
      // a(i) の添字の形
      const name = gPool[gAst[ni].SIdx];
      const idx = FindVar(name);
      const args = gAst[ni].A;
      if (idx < 0 || CountArgs(args) !== 1) {
        Print("ByRef needs a variable: " + name);
        return 0;
      }
      if (!EmitExpr(ArgAt(args, 0))) return 0;
      EmitScaleAddBase(idx);
      gLValueSize = gVarSize[idx];
      EmitAsm("mov eax, ebx");
      return 1;
    }
    Print("ByRef needs a variable");
    return 0;
  }

  const STR_BUILTINS_1 = ["len", "asc", "strptr", "chr$", "str$", "hex$", "val", "loword", "hiword", "makeintresource"];
  const STR_BUILTIN_CALL = { len: "_rt_Len", asc: "_rt_Asc", "str$": "_rt_Str", "hex$": "_rt_Hex", val: "_rt_Val" };

  function EmitExpr(ni) {
    if (ni < 0) return 0;
    const kind = gAst[ni].Kind;
    const op = gAst[ni].Op;

    if (kind === NK_NUM) {
      EmitAsmImm("mov eax, ", gAst[ni].IVal);
      return 1;
    }

    if (kind === NK_STR) {
      const label = AddStringLit$('"' + gPool[gAst[ni].SIdx] + '"');
      EmitAsm("push " + label);
      EmitAsm("pop eax");
      return 1;
    }

    if (kind === NK_IDENT) {
      const name = gPool[gAst[ni].SIdx];
      if (Lower$(name) === "null") {
        EmitAsm("mov eax, 0");
        return 1;
      }
      // Function の中で自分の名前 → 戻り値のスロット
      if (gInProc !== 0 && gProcIsFunc !== 0 && StrEqCI(name, gProcName)) {
        EmitAsm("mov ebx, ebp");
        EmitAsmImm("add ebx, ", gRetOff);
        EmitAsmLoadEbx();
        return 1;
      }
      const ci = FindConst(name);
      if (ci >= 0) {
        EmitAsmImm("mov eax, ", gConstVal[ci]);
        return 1;
      }
      const idx = FindVar(name);
      if (idx >= 0) {
        if (gVarCount[idx] > 1) {
          // 配列の名前だけ → 先頭のアドレス
          EmitAddrVar(idx);
          EmitAsm("mov eax, ebx");
        } else if (gVarTypeIdx[idx] >= 0 && gVarIsPtr[idx] === 0) {
          // Type の変数 → ByRef と同じくアドレスを渡す（CreateProcess などの API 向け）
          EmitAddrVar(idx);
          EmitAsm("mov eax, ebx");
        } else {
          EmitLoadVar(idx);
        }
        return 1;
      }
      Print("error: unknown or undeclared name in expression: " + name);
      Print("  hint: Dim/Const it first, or check spelling; unary minus uses '- x' form");
      return 0;
    }

    if (kind === NK_UNARY && op === OP_NEG) {
      if (!EmitExpr(gAst[ni].A)) return 0;
      EmitAsm("neg eax");
      return 1;
    }

    if (kind === NK_BIN) {
      const A = gAst[ni].A, B = gAst[ni].B;
      if (op === OP_ADD && (AstIsString(A) || AstIsString(B))) {
        EnsureStringRt();
        if (!EmitExpr(B)) return 0;
        EmitAsm("push eax");
        if (!EmitExpr(A)) return 0;
        EmitAsm("push eax");
        EmitAsm("call _rt_Cat");
        return 1;
      }
      if (op === OP_SUB || op === OP_DIV || op === OP_MOD) {
        if (!EmitExpr(A)) return 0;
        EmitAsm("push eax");
        if (!EmitExpr(B)) return 0;
        EmitAsm("mov ecx, eax");
        EmitAsm("pop eax");
        if (op === OP_SUB) {
          EmitAsm("sub eax, ecx");
        } else {
          // 割り算は符号なし（div）
          EmitAsm("xor edx, edx");
          EmitAsm("div ecx");
          if (op === OP_MOD) EmitAsm("mov eax, edx");
        }
        return 1;
      }
      if (!EmitExpr(A)) return 0;
      EmitAsm("push eax");
      if (!EmitExpr(B)) return 0;
      EmitAsm("pop ecx");
      if (op === OP_ADD) EmitAsm("add eax, ecx");
      else if (op === OP_MUL) EmitAsm("imul eax, ecx");
      else if (op === OP_AND) EmitAsm("and eax, ecx");
      else if (op === OP_OR) EmitAsm("or eax, ecx");
      else if (op === OP_XOR) EmitAsm("xor eax, ecx");
      else {
        Print("unknown bin op");
        return 0;
      }
      return 1;
    }

    if (kind === NK_VARPTR) {
      // VarPtr(どんな左辺値でも)。member[i] や ByRef の実体も
      if (!EmitLValueAddr(gAst[ni].A)) {
        Print("VarPtr bad form");
        return 0;
      }
      return 1;
    }

    if (kind === NK_SIZEOF) {
      const name = gPool[gAst[ni].SIdx];
      const idx = FindVar(name);
      if (idx >= 0) {
        EmitAsmImm("mov eax, ", gVarSize[idx]);
        return 1;
      }
      const sz = TypeSizeOf(name);
      if (sz > 0) {
        EmitAsmImm("mov eax, ", sz);
        return 1;
      }
      Print("unknown SizeOf target: " + name);
      return 0;
    }

    if (kind === NK_ADDRESSOF) {
      // 手続きのラベル _Name のアドレス（stdcall のコールバック用）
      const name = gPool[gAst[ni].SIdx];
      if (!IsIdentName(name)) {
        Print("AddressOf needs procedure name");
        return 0;
      }
      EmitAsm("mov eax, _" + name);
      return 1;
    }

    if (kind === NK_MEMBER) {
      if (!EmitMemberLValue(ni)) {
        Print("error: bad member access");
        Print("  hint: base must be a Dim'd Type, or typedPtr[i].field");
        return 0;
      }
      EmitLoadSized(gLValueSize);
      return 1;
    }

    if (kind === NK_INDEX) {
      if (!EmitIndexLValue(ni)) {
        Print("index base must be ident or member");
        return 0;
      }
      EmitLoadSized(gLValueSize);
      return 1;
    }

    if (kind === NK_CALL) {
      const name = gPool[gAst[ni].SIdx];
      const args = gAst[ni].A;
      const nArgs = CountArgs(args);
      let idx = FindVar(name);

      // 変数の a(i) の添字
      if (idx >= 0) {
        if (nArgs !== 1) {
          Print("bad index arity: " + name);
          return 0;
        }
        if (!EmitExpr(ArgAt(args, 0))) return 0;
        EmitScaleAddBase(idx);
        EmitLoadSized(gVarSize[idx]);
        return 1;
      }

      // 文字列などの組み込み
      const ln = Lower$(name);
      const a0 = ArgAt(args, 0), a1 = ArgAt(args, 1), a2 = ArgAt(args, 2);
      if (STR_BUILTINS_1.indexOf(ln) >= 0) {
        if (nArgs !== 1) {
          Print(ln + " needs 1 argument");
          return 0;
        }
        // Len(Type の変数) は値を読まずに大きさを返す
        if (ln === "len" && gAst[a0].Kind === NK_IDENT) {
          idx = FindVar(gPool[gAst[a0].SIdx]);
          if (idx >= 0 && gVarIsStr[idx] === 0 && gVarTypeIdx[idx] >= 0 && gVarCount[idx] === 1) {
            EmitAsmImm("mov eax, ", gTypeSize[gVarTypeIdx[idx]]);
            return 1;
          }
        }
        if (!EmitExpr(a0)) return 0;
        if (ln === "strptr") return 1;
        if (ln === "loword") {
          EmitAsm("and eax, 65535");
          return 1;
        }
        if (ln === "hiword") {
          EmitAsm("shr eax, 16");
          EmitAsm("and eax, 65535");
          return 1;
        }
        if (ln === "makeintresource") return 1;
        EnsureStringRt();
        EmitAsm("push eax");
        EmitAsm("call " + (Object.prototype.hasOwnProperty.call(STR_BUILTIN_CALL, ln) ? STR_BUILTIN_CALL[ln] : "_rt_Chr"));
        return 1;
      }
      if (ln === "left$") {
        if (nArgs !== 2) {
          Print("Left$ needs 2 arguments");
          return 0;
        }
        EnsureStringRt();
        if (!EmitExpr(a1)) return 0;
        EmitAsm("push eax");
        if (!EmitExpr(a0)) return 0;
        EmitAsm("push eax");
        EmitAsm("call _rt_Left");
        return 1;
      }
      if (ln === "right$") {
        // Right$(s, n) = Mid$(s, Len(s) - n + 1, n)
        if (nArgs !== 2) {
          Print("Right$ needs 2 arguments");
          return 0;
        }
        EnsureStringRt();
        if (!EmitExpr(a0)) return 0;
        EmitAsm("push eax");
        EmitAsm("push eax");
        EmitAsm("call _rt_Len");
        EmitAsm("push eax");
        if (!EmitExpr(a1)) return 0;
        EmitAsm("mov ecx, eax");
        EmitAsm("pop eax");
        EmitAsm("sub eax, ecx");
        EmitAsm("add eax, 1");
        EmitAsm("pop edx");
        EmitAsm("push ecx");
        EmitAsm("push eax");
        EmitAsm("push edx");
        EmitAsm("call _rt_Mid");
        return 1;
      }
      if (ln === "mid$") {
        if (nArgs !== 2 && nArgs !== 3) {
          Print("Mid$ needs 2 or 3 arguments");
          return 0;
        }
        EnsureStringRt();
        if (nArgs === 3) {
          if (!EmitExpr(a2)) return 0;
        } else {
          EmitAsm("mov eax, -1");
        }
        EmitAsm("push eax");
        if (!EmitExpr(a1)) return 0;
        EmitAsm("push eax");
        if (!EmitExpr(a0)) return 0;
        EmitAsm("push eax");
        EmitAsm("call _rt_Mid");
        return 1;
      }

      // ふつうの呼び出し（stdcall: 右の引数から push）
      const si = FindSig(name);
      for (let i = nArgs - 1; i >= 0; i--) {
        if (SigArgByRef(si, i)) {
          if (!EmitLValueAddr(ArgAt(args, i))) return 0;
        } else {
          if (!EmitExpr(ArgAt(args, i))) return 0;
        }
        EmitAsm("push eax");
      }
      EmitCallName(name);
      return 1;
    }

    Print("EmitExpr: bad node");
    return 0;
  }

  // 条件が偽なら falseLab へ跳ぶ
  function EmitCond(ni, falseLab) {
    if (ni < 0) return 0;
    const a = gAst[ni];

    if (a.Kind === NK_LOGOR) {
      const rightLab = NewLabel$();
      const doneLab = NewLabel$();
      if (!EmitCond(a.A, rightLab)) return 0;
      EmitAsm2("jmp ", doneLab);
      EmitLabel(rightLab);
      if (!EmitCond(a.B, falseLab)) return 0;
      EmitLabel(doneLab);
      return 1;
    }

    if (a.Kind === NK_LOGAND) {
      if (!EmitCond(a.A, falseLab)) return 0;
      return EmitCond(a.B, falseLab);
    }

    if (a.Kind === NK_CMP) {
      const op = a.Op;
      const isStr = AstIsString(a.A) | AstIsString(a.B);
      if ((op === OP_EQ || op === OP_NE) && isStr !== 0) {
        EnsureStringRt();
        if (!EmitExpr(a.B)) return 0;
        EmitAsm("push eax");
        if (!EmitExpr(a.A)) return 0;
        EmitAsm("push eax");
        EmitAsm("call _lstrcmpA@8");
        EmitAsm("cmp eax, 0");
        EmitAsm((op === OP_EQ ? "jne " : "je ") + falseLab);
        return 1;
      }
      if (!EmitExpr(a.A)) return 0;
      EmitAsm("push eax");
      if (!EmitExpr(a.B)) return 0;
      EmitAsm("pop ecx");
      EmitAsm("cmp ecx, eax");
      const JUMP = { [OP_EQ]: "jne ", [OP_NE]: "je ", [OP_LT]: "jge ", [OP_GT]: "jle ", [OP_LE]: "jg ", [OP_GE]: "jl " };
      if (Object.prototype.hasOwnProperty.call(JUMP, op)) EmitAsm(JUMP[op] + falseLab);
      return 1;
    }

    // 値の真偽
    if (!EmitExpr(ni)) return 0;
    EmitAsm("cmp eax, 0");
    EmitAsm("je " + falseLab);
    return 1;
  }

  // ===== 08-compile.js — abcCompile.abp（式・文のコンパイルと CompileBuffer、#include の展開）=====
  // Compile* は成功で 1、失敗で 0（エラーは Print 済み）

  // 式の最後の「As 型」を外す（深さ 0 の最後の " as " の後ろが型名のときだけ）
  function StripTypeCast$(expr) {
    const t = Trim$(expr);
    const n = t.length;
    if (n < 4) return t;
    const low = Lower$(t);
    let depth = 0, inQ = 0, pos = 0;
    for (let i = 0; i < n; i++) {
      const c = t.charCodeAt(i);
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === CH_LPAREN || c === CH_LBRACK) {
        depth++;
      } else if (c === CH_RPAREN || c === CH_RBRACK) {
        depth--;
      } else if (depth === 0 && i + 3 < n && Mid$(low, i + 1, 4) === " as ") {
        let r = Trim$(Mid$(t, i + 5, n - i - 4));
        if (Left$(r, 1) === "*") r = Trim$(Mid$(r, 2, r.length - 1));
        if (IsIdentName(r)) pos = i + 1;
      }
    }
    return pos > 0 ? Trim$(Left$(t, pos - 1)) : t;
  }

  // 式 → eax
  function GenArith(expr) {
    gParseCondMode = 0;
    const e = StripTypeCast$(expr);
    if (!LexExpr(e)) return 0;
    const ni = ParseExpr();
    if (ni < 0) return 0;
    if (TokPeek() !== TK_EOF) {
      Print("junk after expression: " + expr);
      return 0;
    }
    return EmitExpr(ni);
  }

  // 左辺値のアドレス → eax（ByRef の実引数用）
  function GenArithAddr(expr) {
    gParseCondMode = 0;
    const e = StripTypeCast$(expr);
    if (!LexExpr(e)) return 0;
    const ni = ParseExpr();
    if (ni < 0) return 0;
    if (TokPeek() !== TK_EOF) {
      Print("junk after expression: " + expr);
      return 0;
    }
    return EmitLValueAddr(ni);
  }

  function GenCond(expr, falseLab) {
    let e = Trim$(expr);
    // 外側の (...) をはがす（括弧の中の And / Or を見落とさないため）
    let n = e.length;
    while (n >= 2) {
      if (e.charCodeAt(0) !== CH_LPAREN) break;
      if (MatchClose(e, n, 0) !== n - 1) break;
      e = Trim$(Mid$(e, 2, n - 2));
      n = e.length;
    }
    gParseCondMode = 1;
    if (!LexExpr(e)) return 0;
    const ni = ParseCondExpr();
    if (ni < 0) return 0;
    if (TokPeek() !== TK_EOF) {
      Print("junk after condition: " + e);
      return 0;
    }
    return EmitCond(ni, falseLab);
  }

  // lineBuf[0..n) のコメントを消して前後の空白を取る（その場で書き換え）。戻り値は新しい長さ（元は ByRef n）
  function PrepSourceLine(p, n) {
    if (n <= 0) return 0;
    let inQ = 0;
    for (let i = 0; i < n; i++) {
      const c = p[i];
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === CH_SQUOTE) {
        n = i;
        break;
      }
    }
    let lo = 0;
    while (lo < n && (p[lo] === CH_SP || p[lo] === CH_TAB)) lo++;
    if (lo >= n) {
      p[0] = 0;
      return 0;
    }
    let hi = n - 1;
    while (hi > lo && (p[hi] === CH_SP || p[hi] === CH_TAB)) hi--;
    if (lo > 0) {
      p.copyWithin(0, lo, hi + 1);
      n = hi - lo + 1;
    } else {
      n = hi - lo + 1;
    }
    p[n] = 0;
    return n;
  }

  // 文を区切る ':'（文字列・()・[] の外。左から）。1 始まり、なければ 0
  function FindStmtColon(expr) {
    let depth = 0, inQ = 0;
    for (let i = 0; i < expr.length; i++) {
      const c = expr.charCodeAt(i);
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === CH_LPAREN || c === CH_LBRACK) {
        depth++;
      } else if (c === CH_RPAREN || c === CH_RBRACK) {
        depth--;
      } else if (depth === 0 && c === CH_COLON) {
        return i + 1;
      }
    }
    return 0;
  }

  // カンマで引数を分けて gArgs へ（文字列・括弧の中のカンマは見ない）
  function SplitArgs(argsText) {
    gNArgs = 0;
    const n = argsText.length;
    if (n === 0) return 1;
    let start = 0, inQ = 0, quote = 0, depth = 0;
    for (let i = 0; i < n; i++) {
      const c = argsText.charCodeAt(i);
      if (inQ) {
        if (c === quote) inQ = 0;
      } else if (c === CH_DQUOTE || c === CH_SQUOTE) {
        inQ = 1;
        quote = c;
      } else if (c === CH_LPAREN || c === CH_LBRACK) {
        depth++;
      } else if (c === CH_RPAREN || c === CH_RBRACK) {
        depth--;
      } else if (c === CH_COMMA && depth === 0) {
        if (gNArgs >= MAX_ARGS) {
          Print("error: too many arguments (max " + Trim$(Str$(MAX_ARGS)) + ")");
          return 0;
        }
        gArgs[gNArgs++] = Trim$(Mid$(argsText, start + 1, i - start));
        start = i + 1;
      }
    }
    if (inQ) {
      Print("error: unterminated string in arguments");
      return 0;
    }
    if (gNArgs >= MAX_ARGS) {
      Print("error: too many arguments (max " + Trim$(Str$(MAX_ARGS)) + ")");
      return 0;
    }
    gArgs[gNArgs++] = Trim$(Mid$(argsText, start + 1, n - start));
    return 1;
  }

  // NULL / MB_OK → 0、文字列 → str_N、それ以外はそのまま
  function ArgToAsm$(arg) {
    const t = Trim$(arg);
    if (IsStringLit(t)) return AddStringLit$(t);
    if (t === "NULL" || t === "MB_OK") return "0";
    return t;
  }

  // 最後の ')' の位置（1 始まり）
  function lastCloseParen(s) {
    for (let a = s.length; a >= 1; a--) if (Mid$(s, a, 1) === ")") return a;
    return 0;
  }

  function CompileMessageBox(lineStr) {
    const lp = InStr(1, lineStr, "(");
    const rp = lastCloseParen(lineStr);
    if (lp === 0 || rp === 0 || rp <= lp) {
      Print("bad MessageBox syntax: " + lineStr);
      return 0;
    }
    if (!SplitArgs(ArgsBetween$(lineStr, lp, rp))) return 0;
    if (gNArgs !== 4) {
      Print("MessageBox needs 4 arguments, got " + Str$(gNArgs));
      return 0;
    }
    for (let a = 0; a < gNArgs; a++) gAsmArgs[a] = ArgToAsm$(gArgs[a]);
    // stdcall: 右から左へ push
    for (let a = gNArgs - 1; a >= 0; a--) EmitAsm("push    " + gAsmArgs[a]);
    EmitAsm("call    _MessageBoxA@16");
    SbAppendCRLF(gSbText);
    gUseMsgBox = 1;
    return 1;
  }

  function CompilePrint(lineStr) {
    const e = Trim$(Mid$(lineStr, 6, lineStr.length - 5));
    if (e === "") {
      Print("Print needs expression");
      return 0;
    }
    EnsureStringRt();
    if (IsStringExpr(e)) {
      if (!GenArith(e)) return 0;
    } else {
      if (!GenArith(e)) return 0;
      EmitAsm("push eax");
      EmitAsm("call _rt_Str");
    }
    EmitAsm("push eax");
    EmitAsm("call _rt_Print");
    return 1;
  }

  // Input var — 1 行読む。String ならそのまま、ほかは Val して代入
  function CompileInput(lineStr) {
    const name = Trim$(Mid$(lineStr, 6, lineStr.length - 5));
    if (name === "") {
      Print("Input needs variable");
      return 0;
    }
    const idx = FindVar(name);
    if (idx < 0) {
      Print("undeclared variable: " + name);
      return 0;
    }
    EnsureStringRt();
    gUseInput = 1;
    EmitAsm("call _rt_Input");
    if (gVarIsStr[idx] === 0) {
      EmitAsm("push eax");
      EmitAsm("call _rt_Val");
    }
    EmitStoreVar(idx);
    return 1;
  }

  function CompileExitProcess(lineStr) {
    const lp = InStr(1, lineStr, "(");
    const rp = lastCloseParen(lineStr);
    if (lp === 0 || rp === 0 || rp <= lp) {
      Print("bad ExitProcess syntax: " + lineStr);
      return 0;
    }
    const argsText = ArgsBetween$(lineStr, lp, rp);
    if (argsText === "") {
      Print("ExitProcess needs 1 argument");
      return 0;
    }
    if (!GenArith(argsText)) return 0;
    EmitAsm("push eax");
    EmitCallName("ExitProcess");
    gEmittedExit = 1;
    return 1;
  }

  // Const の右辺: 数 / Const の名前 / + - * ( を含む式
  function constValueOf(expr) {
    let ci = FindConst(expr);
    if (ci >= 0) return { ok: 1, v: gConstVal[FindConst(expr)] };
    if (InStr(1, expr, "+") > 0 || InStr(1, expr, "-") > 1 || InStr(1, expr, "*") > 0 || InStr(1, expr, "(") > 0) {
      // Const の式（MAX - 1 や (A+B)）。先頭の '-' 1 つは IsNumStr の方
      return { ok: 1, v: ParseCountExpr(expr) };
    }
    return { ok: 0, v: 0 };
  }

  function CompileConst(lineStr) {
    const rest = Trim$(Mid$(lineStr, 6, lineStr.length - 5));
    const pos = FindOp1(rest, "=");
    if (pos === 0) {
      Print("Const needs =: " + lineStr);
      return 0;
    }
    const name = Trim$(Left$(rest, pos - 1));
    const expr = Trim$(Mid$(rest, pos + 1, rest.length - pos));
    let v;
    if (IsNumStr(expr)) {
      v = ParseNum(expr);
    } else {
      const r = constValueOf(expr);
      if (!r.ok) {
        Print("Const needs number or Const: " + lineStr);
        return 0;
      }
      v = r.v;
    }
    let ci = FindConst(name);
    if (ci >= 0) {
      if (gConstVal[ci] === v) return 1;
      Print("error: duplicate Const: " + name);
      Print("  hint: already defined (often from Include/default); remove the duplicate");
      return 0;
    }
    if (gNConsts >= MAX_CONSTS) {
      Print("error: too many Const (max " + Trim$(Str$(MAX_CONSTS)) + ")");
      return 0;
    }
    ci = gNConsts;
    NormTypeName(name);
    gConstName[ci] = MakeStr(gNormType);
    gConstVal[ci] = v;
    gNConsts++;
    return 1;
  }

  // 配列の添字の定数式: 数 / Const / + - * と括弧
  function ParseCountAtom(s) {
    const t = Trim$(s);
    const n = t.length;
    if (n === 0) {
      Print("bad array size: (empty)");
      return 0;
    }
    if (Left$(t, 1) === "(" && Right$(t, 1) === ")" && MatchClose(t, n, 0) === n - 1) {
      return ParseCountExpr(Mid$(t, 2, n - 2));
    }
    if (IsNumStr(t)) return ParseNum(t);
    const ci = FindConst(t);
    if (ci >= 0) return gConstVal[ci];
    Print("bad array size: " + s);
    return 0;
  }

  // 深さ 0 の演算子を右から探す（先頭の 1 文字は符号として見ない）
  function findTopOp(t, isOp) {
    let depth = 0;
    for (let i = t.length - 1; i >= 1; i--) {
      const c = t.charCodeAt(i);
      if (c === CH_RPAREN) depth++;
      else if (c === CH_LPAREN) depth--;
      else if (depth === 0 && isOp(c)) return i + 1;
    }
    return 0;
  }

  function ParseCountExpr(s) {
    let t = Trim$(s);
    let n = t.length;
    if (n === 0) {
      Print("bad array size: (empty)");
      return 0;
    }
    // 外側の (...) をはがす
    while (n >= 2) {
      if (t.charCodeAt(0) !== CH_LPAREN) break;
      if (MatchClose(t, n, 0) !== n - 1) break;
      t = Trim$(Mid$(t, 2, n - 2));
      n = t.length;
    }
    let opPos = findTopOp(t, c => c === CH_PLUS || c === CH_MINUS);
    if (opPos > 0) {
      const op = Mid$(t, opPos, 1);
      const leftV = ParseCountExpr(Left$(t, opPos - 1));
      const rightV = ParseCountExpr(Mid$(t, opPos + 1, n - opPos));
      return op === "+" ? (leftV + rightV) | 0 : (leftV - rightV) | 0;
    }
    opPos = findTopOp(t, c => c === CH_STAR);
    if (opPos > 0) {
      const leftV = ParseCountExpr(Left$(t, opPos - 1));
      const rightV = ParseCountExpr(Mid$(t, opPos + 1, n - opPos));
      return Math.imul(leftV, rightV);
    }
    return ParseCountAtom(t);
  }

  // ホストの WinAPI ヘッダーの代わりに最初から持っている Const（名前は小文字）
  function InitBuiltinConsts() {
    const list = [
      ["max_path", 260], ["null", 0], ["invalid_handle_value", -1], ["generic_read", 0x80000000 | 0],
      ["generic_write", 0x40000000], ["file_share_read", 1], ["open_existing", 3], ["create_always", 2],
      ["file_attribute_normal", 128], ["infinite", -1], ["mb_ok", 0],
    ];
    gNConsts = 0;
    for (const [name, v] of list) {
      gConstName[gNConsts] = name;
      gConstVal[gNConsts] = v;
      gNConsts++;
    }
  }

  // Type 名（"Type " の 5 文字は呼ぶ側で確かめてある）。同じ名前がもうあれば、そのフィールドは読み捨てる
  function CompileTypeStart(p) {
    const n = p.length;
    if (!IsIdentBytes(p, 5, n - 5)) {
      Print("bad Type");
      return 0;
    }
    NormTypeBytes(p, 5, n - 5);
    if (FindTypeNorm() >= 0) {
      gCurType = -2;
      gInType = 1;
      return 1;
    }
    if (gNTypes >= MAX_TYPES) {
      Print("too many Type");
      return 0;
    }
    const off = ArenaPutNorm();
    if (off < 0) return 0;
    gCurType = gNTypes;
    gTypeNameOff[gCurType] = off;
    gTypeNameLen[gCurType] = gNormTypeLen;
    gTypeSize[gCurType] = 0;
    gTypeFirstField[gCurType] = -1;
    gTypeLastField[gCurType] = -1;
    gNTypes++;
    gInType = 1;
    return 1;
  }

  // Type のフィールド: 名前 [ (N) ] As 型
  function CompileTypeField(p) {
    const n = p.length;
    if (gCurType === -2) return 1;
    // " as " を探す（as の後ろは空白かタブ）
    let pos = -1;
    for (let i = 0; i + 3 < n; i++) {
      if (ToLowerChar(p.charCodeAt(i)) === CH_SP &&
          ToLowerChar(p.charCodeAt(i + 1)) === CH_LA && ToLowerChar(p.charCodeAt(i + 2)) === CH_LS &&
          (p.charCodeAt(i + 3) === CH_SP || p.charCodeAt(i + 3) === CH_TAB)) {
        pos = i;
        break;
      }
    }
    if (pos < 0) {
      Print("Type field needs As");
      return 0;
    }
    let count = 1;
    const nameStart = 0;
    // As の前の空白を除いた名前の終わり（Name(7)   As → ")" を見る）
    let nameLen = pos;
    while (nameLen > 0) {
      const ca = p.charCodeAt(nameLen - 1);
      if (ca !== CH_SP && ca !== CH_TAB) break;
      nameLen--;
    }
    let lb = -1;
    for (let i = 0; i <= nameLen - 1; i++) {
      const c = p.charCodeAt(i);
      if (c === CH_LPAREN || c === CH_LBRACK) { lb = i; break; }
    }
    if (lb > 0) {
      const o = p.charCodeAt(lb), last = p.charCodeAt(nameLen - 1);
      if ((o === CH_LPAREN && last !== CH_RPAREN) || (o === CH_LBRACK && last !== CH_RBRACK)) {
        Print("bad Type field array");
        return 0;
      }
      count = (ParseCountExpr(SliceToStr$(p, lb + 1, nameLen - lb - 2)) + 1) | 0;
      nameLen = lb;
    }
    if (!IsIdentBytes(p, nameStart, nameLen)) {
      Print("bad Type field");
      return 0;
    }
    NormTypeBytes(p, pos + 4, n - pos - 4);
    const isPtr = ExpandTypeNameNorm();
    let sz = TypeSizeOfNorm();
    let align;
    // ポインター: 置き場所は 4 バイト。添字のときの要素の大きさは sz
    if (isPtr !== 0) {
      if (sz === 0) sz = 1;
      align = 4;
    } else {
      if (sz === 0) {
        Print("bad Type field");
        return 0;
      }
      align = sz > 4 ? 4 : sz;
    }
    if (count <= 0 || gNFields >= MAX_FIELDS) {
      Print("bad Type field");
      return 0;
    }
    let off = gTypeSize[gCurType];
    while (off % align !== 0) off++;
    const fi = gNFields;
    gFieldType[fi] = FindTypeNorm();
    NormTypeBytes(p, nameStart, nameLen);
    const nameOff = ArenaPutNorm();
    if (nameOff < 0) return 0;
    gFieldNameOff[fi] = nameOff;
    gFieldNameLen[fi] = gNormTypeLen;
    gFieldOff[fi] = off;
    gFieldIsPtr[fi] = isPtr;
    gFieldElemSize[fi] = sz;
    gFieldSize[fi] = isPtr !== 0 ? 4 : sz;
    gFieldCount[fi] = count;
    gFieldNext[fi] = -1;
    if (gTypeFirstField[gCurType] < 0) gTypeFirstField[gCurType] = fi;
    else gFieldNext[gTypeLastField[gCurType]] = fi;
    gTypeLastField[gCurType] = fi;
    gNFields++;
    gTypeSize[gCurType] = (off + Math.imul(gFieldSize[fi], count)) | 0;
    return 1;
  }

  function CompileTypeEnd() {
    if (gInType === 0) {
      Print("End Type without Type");
      return 0;
    }
    gInType = 0;
    gCurType = -1;
    return 1;
  }

  // 最初の深さ 0 のカンマ（1 始まり）。括弧・引用符の中は見ない
  function FindCommaTop(expr) {
    let depth = 0, inQ = 0;
    for (let i = 0; i < expr.length; i++) {
      const c = expr.charCodeAt(i);
      if (inQ) {
        if (c === CH_DQUOTE) inQ = 0;
      } else if (c === CH_DQUOTE) {
        inQ = 1;
      } else if (c === CH_LPAREN || c === CH_LBRACK) {
        depth++;
      } else if (c === CH_RPAREN || c === CH_RBRACK) {
        depth--;
      } else if (depth === 0 && c === CH_COMMA) {
        return i + 1;
      }
    }
    return 0;
  }

  // 変数 1 つ: "name As T" / "name=expr As T" / "name As T = expr"
  function CompileOneDim(decl) {
    const pos = InStr(1, Lower$(decl), " as ");
    if (pos === 0) {
      Print("Dim needs As: " + decl);
      return 0;
    }
    let namePart = Trim$(Left$(decl, pos - 1));
    let typeName = Trim$(Mid$(decl, pos + 4, decl.length - pos - 3));
    let initExpr = "";

    let eqPos = InStr(1, typeName, "=");
    if (eqPos > 0) {
      initExpr = Trim$(Mid$(typeName, eqPos + 1, typeName.length - eqPos));
      typeName = Trim$(Left$(typeName, eqPos - 1));
    } else {
      eqPos = FindOp1(namePart, "=");
      if (eqPos > 0) {
        initExpr = Trim$(Mid$(namePart, eqPos + 1, namePart.length - eqPos));
        namePart = Trim$(Left$(namePart, eqPos - 1));
      }
    }

    const ex = ExpandTypeName(typeName);
    typeName = ex.typeName;
    const isPtr = ex.isPtr;
    const elemSize = TypeSizeOf(typeName);
    if (elemSize === 0) {
      Print("unknown type: " + typeName);
      return 0;
    }

    let count = 1;
    let name = namePart;
    const n = namePart.length;
    let lb = 0;
    for (let i = 0; i < n; i++) {
      const c = namePart.charCodeAt(i);
      if (c === CH_LPAREN || c === CH_LBRACK) { lb = i + 1; break; }
    }
    if (lb > 1) {
      const o = namePart.charCodeAt(lb - 1), last = namePart.charCodeAt(n - 1);
      if ((o === CH_LPAREN && last === CH_RPAREN) || (o === CH_LBRACK && last === CH_RBRACK)) {
        name = Trim$(Left$(namePart, lb - 1));
        // Dim a(N) → 添字 0..N（N+1 個）。VB / AB と同じ
        count = (ParseCountExpr(Mid$(namePart, lb + 1, n - lb - 1)) + 1) | 0;
        if (count <= 0) return 0;
        if (isPtr !== 0) {
          Print("pointer array not supported: " + decl);
          return 0;
        }
        if (initExpr !== "") {
          Print("array Dim cannot have initializer: " + decl);
          return 0;
        }
      } else {
        Print("bad Dim name: " + decl);
        return 0;
      }
    }

    if (FindVar(name) >= 0) {
      Print("duplicate Dim: " + name);
      return 0;
    }
    const isStr = Lower$(typeName) === "string" ? 1 : 0;
    const typeIdx = FindType(typeName);
    const varIdx = AddVarEx(name, elemSize, count, isPtr, isStr);
    if (varIdx < 0) return 0;
    gVarTypeIdx[varIdx] = typeIdx;
    if (initExpr !== "") {
      if (!GenArith(initExpr)) return 0;
      EmitStoreVar(FindVar(name));
    } else if (isStr !== 0) {
      EnsureStringRt();
      if (count === 1) {
        EmitAsm("push str_empty");
        EmitAsm("pop eax");
        EmitStoreVar(FindVar(name));
      } else if (gVarIsGlobal[varIdx] === 0) {
        // ローカルの String 配列は 0 で埋める
        EmitAddrVar(FindVar(name));
        EmitAsm("mov ecx, " + Trim$(Str$(Math.imul(count, 4))));
        EmitAsm("xor eax, eax");
        const lab = NewLabel$();
        const lab2 = NewLabel$();
        EmitLabel(lab);
        EmitAsm("cmp ecx, 0");
        EmitAsm("je " + lab2);
        EmitAsmStoreEbx();
        EmitAsm("add ebx, 4");
        EmitAsm("sub ecx, 4");
        EmitAsm2("jmp ", lab);
        EmitLabel(lab2);
      }
    }
    return 1;
  }

  function CompileDim(lineStr) {
    let rest = Trim$(Mid$(lineStr, 4, lineStr.length - 3));
    if (rest === "") {
      Print("Dim needs As: " + lineStr);
      return 0;
    }
    // Dim a As T, b As U … のように並べてもよい
    while (rest !== "") {
      const comPos = FindCommaTop(rest);
      let piece;
      if (comPos === 0) {
        piece = Trim$(rest);
        rest = "";
      } else {
        piece = Trim$(Left$(rest, comPos - 1));
        rest = Trim$(Mid$(rest, comPos + 1, rest.length - comPos));
      }
      if (piece === "") {
        Print("bad Dim: " + lineStr);
        return 0;
      }
      if (!CompileOneDim(piece)) return 0;
    }
    return 1;
  }

  function CompileAssign(lineStr) {
    const pos = FindOp1(lineStr, "=");
    if (pos === 0) {
      Print("bad assignment: " + lineStr);
      return 0;
    }
    const lhs = Trim$(Left$(lineStr, pos - 1));
    const expr = Trim$(Mid$(lineStr, pos + 1, lineStr.length - pos));

    // Function の名前への代入 = 戻り値
    if (gInProc !== 0 && gProcIsFunc !== 0 && StrEqCI(lhs, gProcName)) {
      if (!GenArith(expr)) return 0;
      EmitAsm("mov ebx, ebp");
      EmitAsmImm("add ebx, ", gRetOff);
      EmitAsmStoreEbx();
      return 1;
    }

    // メンバーへの代入（x.f / p->f / p[i].f）
    if (InStr(1, lhs, ".") > 0 || InStr(1, lhs, "->") > 0) {
      if (!GenArith(expr)) return 0;
      EmitAsm("push eax");
      if (!GenArithAddr(lhs)) {
        Print("error: cannot assign to member: " + lhs);
        Print("  hint: base must be Dim'd As a Type; for pointers use p->field or p[i].field");
        return 0;
      }
      EmitAsm("mov ebx, eax");
      EmitAsm("pop eax");
      EmitStoreSized(gLValueSize);
      return 1;
    }

    // 添字への代入 a(i)= / a[i]= / p[i]=
    const n = lhs.length;
    let lb = 0;
    for (let i = 0; i < n; i++) {
      const c = lhs.charCodeAt(i);
      if (c === CH_LPAREN || c === CH_LBRACK) { lb = i + 1; break; }
    }
    if (lb > 1) {
      const close = MatchClose(lhs, n, lb - 1);
      if (close === n - 1) {
        const name = Trim$(Left$(lhs, lb - 1));
        const idxExpr = Mid$(lhs, lb + 1, close - lb);
        const idx = FindVar(name);
        if (idx < 0) {
          Print("undeclared variable: " + name);
          return 0;
        }
        if (!GenArith(expr)) return 0;
        EmitAsm("push eax");
        if (!GenArith(idxExpr)) return 0;
        EmitScaleAddBase(idx);
        EmitAsm("pop eax");
        if (gVarSize[idx] === 1) EmitAsmStoreEbxReg("al");
        else if (gVarSize[idx] === 2) EmitAsmStoreEbxReg("ax");
        else EmitAsmStoreEbx();
        return 1;
      }
    }

    const idx = FindVar(lhs);
    if (idx < 0) {
      Print("undeclared variable: " + lhs);
      return 0;
    }
    if (!GenArith(expr)) return 0;
    EmitStoreVar(idx);
    return 1;
  }

  // If / ElseIf の Then の後ろに 1 文だけ書いた形
  function compileThenBody(rest, allowMessageBox, errWord) {
    const lowRest = Lower$(rest);
    let ok;
    if (lowRest === "exit function" || lowRest === "exit sub") ok = CompileExitProc();
    else if (lowRest === "exit while") ok = CompileExitWhile();
    else if (lowRest === "exit do") ok = CompileExitDo();
    else if (lowRest === "exit for") ok = CompileExitFor();
    else if (StartsWith(rest, "ExitProcess(")) ok = CompileExitProcess(rest);
    else if (allowMessageBox && StartsWith(rest, "MessageBox(")) ok = CompileMessageBox(rest);
    else if (FindOp1(rest, "=") > 0) ok = CompileAssign(rest);
    else if (InStr(1, rest, "(") > 1) ok = CompileCallStmt(rest);
    else {
      Print("unsupported " + errWord + " body: " + rest);
      return 0;
    }
    if (!ok) return 0;
    return CompileEndIf();
  }

  function CompileIfThen(lineStr) {
    // If <cond> Then [文]
    let e = Trim$(Mid$(lineStr, 3, lineStr.length - 2));
    const pos = InStr(1, Lower$(e), " then");
    if (pos === 0) {
      Print("If needs Then: " + lineStr);
      return 0;
    }
    const rest = Trim$(Mid$(e, pos + 5, e.length - pos - 4));
    e = Trim$(Left$(e, pos - 1));
    if (gIfSp >= MAX_IF) {
      Print("If nesting too deep");
      return 0;
    }
    const labElse = NewLabel$();
    const labEnd = NewLabel$();
    gIfElse[gIfSp] = labElse;
    gIfEnd[gIfSp] = labEnd;
    gIfSp++;
    if (!GenCond(e, labElse)) return 0;
    if (rest !== "") return compileThenBody(rest, true, "Then");
    return 1;
  }

  function CompileElse() {
    if (gIfSp <= 0) {
      Print("Else without If");
      return 0;
    }
    EmitAsm2("jmp ", gIfEnd[gIfSp - 1]);
    EmitLabel(gIfElse[gIfSp - 1]);
    gIfElse[gIfSp - 1] = "";
    return 1;
  }

  function CompileElseIfThen(lineStr) {
    if (gIfSp <= 0) {
      Print("ElseIf without If");
      return 0;
    }
    // ElseIf <cond> Then [文]
    let e = Trim$(Mid$(lineStr, 7, lineStr.length - 6));
    const pos = InStr(1, Lower$(e), " then");
    if (pos === 0) {
      Print("ElseIf needs Then: " + lineStr);
      return 0;
    }
    const rest = Trim$(Mid$(e, pos + 5, e.length - pos - 4));
    e = Trim$(Left$(e, pos - 1));
    EmitAsm2("jmp ", gIfEnd[gIfSp - 1]);
    EmitLabel(gIfElse[gIfSp - 1]);
    const labElse = NewLabel$();
    gIfElse[gIfSp - 1] = labElse;
    if (!GenCond(e, labElse)) return 0;
    if (rest !== "") return compileThenBody(rest, false, "ElseIf Then");
    return 1;
  }

  function CompileEndIf() {
    if (gIfSp <= 0) {
      Print("End If without If");
      return 0;
    }
    gIfSp--;
    if (gIfElse[gIfSp] !== "") EmitLabel(gIfElse[gIfSp]);
    EmitLabel(gIfEnd[gIfSp]);
    return 1;
  }

  function EnsureSelectSlot(depth) {
    if (depth < 0 || depth >= MAX_SELECT) return;
    if (gSelSlotReady[depth] !== 0) return;
    gSelSlotReady[depth] = 1;
    SbAppendStr(gSbData, "    " + SelectSlotName$(depth) + ":");
    SbAppendCRLF(gSbData);
    SbAppendStr(gSbData, "    dd 0");
    SbAppendCRLF(gSbData);
  }
  const SelectSlotName$ = depth => "v__sel" + Trim$(Str$(depth));

  function CompileSelectCase(lineStr) {
    const e = Trim$(Mid$(lineStr, 12, lineStr.length - 11));
    if (e === "") {
      Print("Select Case needs expression");
      return 0;
    }
    if (gSelSp >= MAX_SELECT) {
      Print("Select Case nesting too deep");
      return 0;
    }
    if (!GenArith(e)) return 0;
    EnsureSelectSlot(gSelSp);
    EmitAsm("mov ebx, " + SelectSlotName$(gSelSp));
    EmitAsmStoreEbx();
    const labEnd = NewLabel$();
    const labNext = NewLabel$();
    gSelEnd[gSelSp] = labEnd;
    gSelNext[gSelSp] = labNext;
    gSelStarted[gSelSp] = 0;
    gSelSp++;
    EmitAsm2("jmp ", labNext);
    return 1;
  }

  function CompileCase(lineStr) {
    if (gSelSp <= 0) {
      Print("Case without Select Case");
      return 0;
    }
    const sp = gSelSp - 1;
    const rest = Trim$(Mid$(lineStr, 5, lineStr.length - 4));
    const lowRest = Lower$(rest);
    if (gSelStarted[sp] !== 0) EmitAsm2("jmp ", gSelEnd[sp]);
    EmitLabel(gSelNext[sp]);
    const labNext = NewLabel$();
    gSelNext[sp] = labNext;
    gSelStarted[sp] = 1;
    if (lowRest === "else") return 1;
    if (!GenArith(rest)) return 0;
    EmitAsm("mov ecx, eax");
    EmitAsm("mov ebx, " + SelectSlotName$(sp));
    EmitAsmLoadEbx();
    EmitAsm("cmp eax, ecx");
    EmitAsm("jne " + labNext);
    return 1;
  }

  function CompileEndSelect() {
    if (gSelSp <= 0) {
      Print("End Select without Select Case");
      return 0;
    }
    const sp = gSelSp - 1;
    EmitAsm2("jmp ", gSelEnd[sp]);
    EmitLabel(gSelNext[sp]);
    EmitLabel(gSelEnd[sp]);
    gSelSp = sp;
    return 1;
  }

  // ----- ループ（gLoopKind: 1 = While, 2 = Do, 3 = For）-----
  function pushLoop(kind, labTop, labCont, labEnd) {
    gLoopTop[gLoopSp] = labTop;
    gLoopCont[gLoopSp] = labCont;
    gLoopEnd[gLoopSp] = labEnd;
    gLoopKind[gLoopSp] = kind;
    gLoopSp++;
  }
  const inLoop = kind => gLoopSp > 0 && gLoopKind[gLoopSp - 1] === kind;

  function CompileWhile(lineStr) {
    const e = Trim$(Mid$(lineStr, 6, lineStr.length - 5));
    if (e === "") {
      Print("While needs condition");
      return 0;
    }
    if (gLoopSp >= MAX_LOOP) {
      Print("loop nesting too deep");
      return 0;
    }
    const labTop = NewLabel$();
    const labEnd = NewLabel$();
    pushLoop(1, labTop, labTop, labEnd);
    EmitLabel(labTop);
    return GenCond(e, labEnd) ? 1 : 0;
  }

  function CompileWend() {
    if (!inLoop(1)) {
      Print("Wend without While");
      return 0;
    }
    gLoopSp--;
    EmitAsm2("jmp ", gLoopTop[gLoopSp]);
    EmitLabel(gLoopEnd[gLoopSp]);
    return 1;
  }

  function CompileExitWhile() {
    if (!inLoop(1)) {
      Print("Exit While without While");
      return 0;
    }
    EmitAsm2("jmp ", gLoopEnd[gLoopSp - 1]);
    return 1;
  }

  // Do / Do While cond / Do Until cond
  function CompileDo(lineStr) {
    const rest = Trim$(Mid$(lineStr, 3, lineStr.length - 2));
    const low = Lower$(rest);
    if (gLoopSp >= MAX_LOOP) {
      Print("loop nesting too deep");
      return 0;
    }
    const labTop = NewLabel$();
    const labEnd = NewLabel$();
    pushLoop(2, labTop, labTop, labEnd);
    EmitLabel(labTop);
    if (rest === "") return 1;
    if (StartsWith(low, "while ")) {
      const e = Trim$(Mid$(rest, 7, rest.length - 6));
      if (e === "") {
        Print("Do While needs condition");
        return 0;
      }
      return GenCond(e, labEnd) ? 1 : 0;
    }
    if (StartsWith(low, "until ")) {
      const e = Trim$(Mid$(rest, 7, rest.length - 6));
      if (e === "") {
        Print("Do Until needs condition");
        return 0;
      }
      // 偽なら本体へ、真なら終わり
      const labBody = NewLabel$();
      if (!GenCond(e, labBody)) return 0;
      EmitAsm2("jmp ", labEnd);
      EmitLabel(labBody);
      return 1;
    }
    Print("bad Do: " + lineStr);
    return 0;
  }

  function CompileLoop(lineStr) {
    if (!inLoop(2)) {
      Print("Loop without Do");
      return 0;
    }
    const sp = gLoopSp - 1;
    const labTop = gLoopTop[sp];
    const labEnd = gLoopEnd[sp];
    const rest = Trim$(Mid$(lineStr, 5, lineStr.length - 4));
    const low = Lower$(rest);
    if (rest === "") {
      EmitAsm2("jmp ", labTop);
      EmitLabel(labEnd);
      gLoopSp = sp;
      return 1;
    }
    if (StartsWith(low, "while ")) {
      const e = Trim$(Mid$(rest, 7, rest.length - 6));
      if (e === "") {
        Print("Loop While needs condition");
        return 0;
      }
      if (!GenCond(e, labEnd)) return 0;
      EmitAsm2("jmp ", labTop);
      EmitLabel(labEnd);
      gLoopSp = sp;
      return 1;
    }
    if (StartsWith(low, "until ")) {
      const e = Trim$(Mid$(rest, 7, rest.length - 6));
      if (e === "") {
        Print("Loop Until needs condition");
        return 0;
      }
      // 真なら終わり、偽なら先頭へ
      if (!GenCond(e, labTop)) return 0;
      EmitLabel(labEnd);
      gLoopSp = sp;
      return 1;
    }
    Print("bad Loop: " + lineStr);
    return 0;
  }

  function CompileExitDo() {
    if (!inLoop(2)) {
      Print("Exit Do without Do");
      return 0;
    }
    EmitAsm2("jmp ", gLoopEnd[gLoopSp - 1]);
    return 1;
  }

  function CompileFor(lineStr) {
    let rest = Trim$(Mid$(lineStr, 4, lineStr.length - 3));
    const pos = FindOp1(rest, "=");
    if (pos === 0) {
      Print("For needs =");
      return 0;
    }
    const varName = Trim$(Left$(rest, pos - 1));
    rest = Trim$(Mid$(rest, pos + 1, rest.length - pos));
    const posTo = InStr(1, Lower$(rest), " to ");
    if (posTo === 0) {
      Print("For needs To");
      return 0;
    }
    const exprFrom = Trim$(Left$(rest, posTo - 1));
    rest = Trim$(Mid$(rest, posTo + 4, rest.length - posTo - 3));
    const posStep = InStr(1, Lower$(rest), " step ");
    let exprTo, exprStep;
    if (posStep > 0) {
      exprTo = Trim$(Left$(rest, posStep - 1));
      exprStep = Trim$(Mid$(rest, posStep + 6, rest.length - posStep - 5));
    } else {
      exprTo = rest;
      exprStep = "1";
    }

    const idx = FindVar(varName);
    if (idx < 0) {
      Print("For variable undeclared: " + varName);
      return 0;
    }
    if (!GenArith(exprFrom)) return 0;
    EmitStoreVar(idx);

    if (gLoopSp >= MAX_LOOP) {
      Print("loop nesting too deep");
      return 0;
    }
    const labTop = NewLabel$();
    const labCont = NewLabel$();
    const labEnd = NewLabel$();
    gForVar[gLoopSp] = varName;
    gForStep[gLoopSp] = exprStep;
    pushLoop(3, labTop, labCont, labEnd);

    EmitLabel(labTop);
    // var > to なら抜ける（Step は正の数のつもり）
    EmitLoadVar(idx);
    EmitAsm("push eax");
    if (!GenArith(exprTo)) return 0;
    EmitAsm("pop ecx");
    EmitAsm("cmp ecx, eax");
    EmitAsm("jg " + labEnd);
    return 1;
  }

  function CompileNext() {
    if (!inLoop(3)) {
      Print("Next without For");
      return 0;
    }
    const sp = gLoopSp - 1;
    const idx = FindVar(gForVar[sp]);
    if (idx < 0) {
      Print("Next: bad variable");
      return 0;
    }
    EmitLabel(gLoopCont[sp]);
    EmitLoadVar(idx);
    EmitAsm("push eax");
    if (!GenArith(gForStep[sp])) return 0;
    EmitAsm("pop ecx");
    EmitAsm("add eax, ecx");
    EmitStoreVar(idx);
    EmitAsm2("jmp ", gLoopTop[sp]);
    EmitLabel(gLoopEnd[sp]);
    gLoopSp = sp;
    return 1;
  }

  function CompileExitFor() {
    if (!inLoop(3)) {
      Print("Exit For without For");
      return 0;
    }
    EmitAsm2("jmp ", gLoopEnd[gLoopSp - 1]);
    return 1;
  }

  // ----- Sub / Function -----
  // 手続きに入るとき、メインの本文と変数表をよけておく（gVarTypeIdx はよけない。元のとおり）
  function SaveMainScope() {
    SbMove(gSbSaved, gSbText);
    gSavedNVars = gNVars;
    gSavedFrame = gFrameSize;
    for (let i = 0; i < gNVars; i++) {
      gSavedVarName[i] = gVarName[i];
      gSavedVarOff[i] = gVarOff[i];
      gSavedVarSize[i] = gVarSize[i];
      gSavedVarCount[i] = gVarCount[i];
      gSavedVarIsPtr[i] = gVarIsPtr[i];
      gSavedVarIsStr[i] = gVarIsStr[i];
      gSavedVarIsGlobal[i] = gVarIsGlobal[i];
      gSavedVarIsByRef[i] = gVarIsByRef[i];
    }
  }
  function RestoreMainScope() {
    SbMove(gSbText, gSbSaved);
    gNVars = gSavedNVars;
    gFrameSize = gSavedFrame;
    for (let i = 0; i < gNVars; i++) {
      gVarName[i] = gSavedVarName[i];
      gVarOff[i] = gSavedVarOff[i];
      gVarSize[i] = gSavedVarSize[i];
      gVarCount[i] = gSavedVarCount[i];
      gVarIsPtr[i] = gSavedVarIsPtr[i];
      gVarIsStr[i] = gSavedVarIsStr[i];
      gVarIsGlobal[i] = gSavedVarIsGlobal[i];
      gVarIsByRef[i] = gSavedVarIsByRef[i];
    }
  }

  function AddArgVar(name, off, elemSize, isPtr, isStr, typeIdx, isByRef) {
    if (gNVars >= MAX_VARS) {
      Print("too many variables");
      return -1;
    }
    const idx = gNVars;
    gVarName[idx] = Lower$(name);
    gVarOff[idx] = off;
    // gVarSize は添字のときの要素の大きさ（ポインター引数なら指す先の大きさ。AddVarEx と同じ）
    gVarSize[idx] = isStr !== 0 ? 4 : elemSize;
    gVarCount[idx] = 1;
    gVarIsPtr[idx] = isPtr;
    gVarIsStr[idx] = isStr;
    gVarIsGlobal[idx] = 0;
    gVarIsByRef[idx] = isByRef;
    gVarTypeIdx[idx] = typeIdx;
    gNVars++;
    return idx;
  }

  function FindSig(name) {
    const n = Lower$(name);
    for (let i = 0; i < gNSigs; i++) if (gSigName[i] === n) return i;
    return -1;
  }
  function SigArgByRef(si, argIndex) {
    if (si < 0 || argIndex < 0) return 0;
    let bit = 1;
    for (let k = 0; k < argIndex; k++) bit = Math.imul(bit, 2);
    return (gSigByRef[si] & bit) !== 0 ? 1 : 0;
  }
  function RegisterSig(name, byRefBits) {
    const n = Lower$(name);
    const i = FindSig(n);
    if (i >= 0) {
      gSigByRef[i] = byRefBits;
      return;
    }
    if (gNSigs >= MAX_PROCS) {
      Print("too many procedures");
      return;
    }
    gSigName[gNSigs] = n;
    gSigByRef[gNSigs] = byRefBits;
    gNSigs++;
  }

  function CompileProcHeader(lineStr, isFunc) {
    if (gInProc !== 0) {
      Print("nested Sub/Function not allowed");
      return 0;
    }
    if (gIfSp !== 0 || gLoopSp !== 0) {
      Print("Sub/Function inside If/loop not allowed");
      return 0;
    }
    const rest = isFunc !== 0 ? Trim$(Mid$(lineStr, 9, lineStr.length - 8)) : Trim$(Mid$(lineStr, 4, lineStr.length - 3));
    const lp = InStr(1, rest, "(");
    if (lp === 0) {
      Print("Sub/Function needs ()");
      return 0;
    }
    const name = Trim$(Left$(rest, lp - 1));
    const rp = lastCloseParen(rest);
    if (rp === 0 || rp <= lp) {
      Print("bad Sub/Function header");
      return 0;
    }
    const argsText = ArgsBetween$(rest, lp, rp);

    SaveMainScope();
    // グローバルは残す。ローカルだけフレームを新しく
    gFrameSize = 0;
    gInProc = 1;
    gProcName = name;
    gProcIsFunc = isFunc;
    gProcArgBytes = 0;
    gRetOff = 0;
    let byRefBits = 0;
    if (isFunc !== 0) {
      // 戻り値のスロット
      gFrameSize = 4;
      gRetOff = -4;
    }

    if (argsText !== "") {
      if (!SplitArgs(argsText)) return 0;
      let argOff = 8;
      let bit = 1;
      for (let i = 0; i < gNArgs; i++) {
        let arg = Trim$(gArgs[i]);
        let argIsByRef = 0;
        // ByRef / ByVal を外す（ByRef はポインター渡しとして覚える）
        if (StartsWith(Lower$(arg), "byref ")) {
          argIsByRef = 1;
          arg = Trim$(Mid$(arg, 7, arg.length - 6));
        } else if (StartsWith(Lower$(arg), "byval ")) {
          arg = Trim$(Mid$(arg, 7, arg.length - 6));
        }
        const pos = InStr(1, Lower$(arg), " as ");
        let argIsStr = 0, argIsPtr = 0, argElem = 4, argTypeIdx = -1;
        if (pos > 0) {
          const ex = ExpandTypeName(Trim$(Mid$(arg, pos + 4, arg.length - pos - 3)));
          const argType = ex.typeName;
          argIsPtr = ex.isPtr;
          if (Lower$(argType) === "string") argIsStr = 1;
          argElem = TypeSizeOf(argType);
          if (argElem <= 0) argElem = 4;
          argTypeIdx = FindType(argType);
          arg = Trim$(Left$(arg, pos - 1));
        }
        if (AddArgVar(arg, argOff, argElem, argIsPtr, argIsStr, argTypeIdx, argIsByRef) < 0) return 0;
        if (argIsByRef !== 0) byRefBits |= bit;
        bit = Math.imul(bit, 2);
        argOff += 4;
        gProcArgBytes += 4;
      }
    }

    RegisterSig(name, byRefBits);
    return 1;
  }

  function emitProcReturn() {
    if (gProcIsFunc !== 0) {
      EmitAsm("mov ebx, ebp");
      EmitAsmImm("add ebx, ", gRetOff);
      EmitAsmLoadEbx();
    }
    EmitAsm("mov esp, ebp");
    EmitAsm("pop ebp");
    if (gProcArgBytes > 0) EmitAsm("ret " + Trim$(Str$(gProcArgBytes)));
    else EmitAsm("ret");
  }

  function CompileEndProc() {
    if (gInProc === 0) {
      Print("End Sub/Function without header");
      return 0;
    }
    if (gIfSp !== 0 || gLoopSp !== 0) {
      Print("unclosed If/loop in procedure");
      return 0;
    }
    // 本文の前にプロローグを差し込む（フレームの大きさは最後に分かる）
    SbMove(gSbTmp, gSbText);
    EmitAsm("push ebp");
    EmitAsm("mov ebp, esp");
    if (gFrameSize > 0) EmitAsm("sub esp, " + Trim$(Str$(gFrameSize)));
    SbAppendSb(gSbText, gSbTmp);
    SbClear(gSbTmp);
    emitProcReturn();

    SbAppendStr(gSbProc, "_" + gProcName + ":");
    SbAppendCRLF(gSbProc);
    SbAppendSb(gSbProc, gSbText);
    SbAppendCRLF(gSbProc);
    SbClear(gSbText);

    gInProc = 0;
    gProcName = "";
    gProcIsFunc = 0;
    RestoreMainScope();
    return 1;
  }

  function CompileExitProc() {
    if (gInProc === 0) {
      Print("Exit Sub/Function outside procedure");
      return 0;
    }
    emitProcReturn();
    return 1;
  }

  function CompileCallStmt(lineStr) {
    const lp = InStr(1, lineStr, "(");
    if (lp <= 1) return 0;
    const name = Trim$(Left$(lineStr, lp - 1));
    const ln = Lower$(name);
    if (ln === "if" || ln === "while" || ln === "for") return 0;
    const rp = lastCloseParen(lineStr);
    if (rp === 0 || rp <= lp) {
      Print("bad call: " + lineStr);
      return 0;
    }
    const argsText = ArgsBetween$(lineStr, lp, rp);
    if (argsText === "") gNArgs = 0;
    else if (!SplitArgs(argsText)) return 0;

    const si = FindSig(name);
    // stdcall: 右の引数から push
    for (let i = gNArgs - 1; i >= 0; i--) {
      if (SigArgByRef(si, i)) {
        if (!GenArithAddr(gArgs[i])) return 0;
      } else {
        if (!GenArith(gArgs[i])) return 0;
      }
      EmitAsm("push eax");
    }
    EmitCallName(name);
    return 1;
  }

  // ----- #include の展開 -----
  // 行の頭（空白の後）が #include か（大文字小文字は区別しない）
  function LineIsIncludeDir(p, n) {
    let i = 0;
    while (i < n && (p[i] === CH_SP || p[i] === CH_TAB)) i++;
    if (i >= n) return 0;
    if (p[i] === CH_SQUOTE) return 0;
    if (p[i] !== CH_HASH) return 0;
    i++;
    if (i + 7 > n) return 0;
    const word = "include";
    for (let k = 0; k < 7; k++) if (ToLowerChar(p[i + k]) !== word.charCodeAt(k)) return 0;
    return 1;
  }

  // dst に展開した結果を足す。うまくいけば 1、失敗は 0（dst は空にする）
  function ExpandIncludesInto(dst, src, srcSize, currentFile, depth) {
    if (depth >= 16) {
      Print("#include nesting/cycle too deep");
      SbClear(dst);
      return 0;
    }
    const lineBuf = new Uint8Array(MAX_LINE + 1);
    const parts = [];
    let i = 0;
    while (i < srcSize) {
      const start = i;
      while (i < srcSize && src[i] !== CH_NL && src[i] !== CH_CR) i++;
      let n = i - start;
      if (n >= MAX_LINE) n = MAX_LINE - 1;
      lineBuf.set(src.subarray(start, start + n));
      lineBuf[n] = 0;
      if (LineIsIncludeDir(lineBuf, n)) {
        const lineStr = MakeStr(lineBuf);
        const q1 = InStr(1, lineStr, Chr$(CH_DQUOTE));
        const q2 = q1 > 0 ? InStr(q1 + 1, lineStr, Chr$(CH_DQUOTE)) : 0;
        if (q1 === 0 || q2 <= q1) {
          Print("bad #include: " + lineStr);
          SbClear(dst);
          return 0;
        }
        const inc = Mid$(lineStr, q1 + 1, q2 - q1 - 1);
        let full = inc;
        if (InStr(1, inc, ":") === 0 && Left$(inc, 1) !== "\\" && Left$(inc, 1) !== "/") {
          full = DirOf$(currentFile) + inc;
        }
        for (let j = 0; j <= depth - 1; j++) {
          if (Lower$(gIncludeStack[j]) === Lower$(full)) {
            Print("#include cycle: " + full);
            SbClear(dst);
            return 0;
          }
        }
        LoadFileToGlobal(full);
        const child = gLoadPtr;
        const childSize = gLastLoadSize;
        if (child === null) {
          Print("cannot include: " + full);
          SbClear(dst);
          return 0;
        }
        gIncludeStack[depth] = full;
        const childSb = SbNew();
        if (!ExpandIncludesInto(childSb, child, childSize, full, depth + 1)) {
          SbClear(dst);
          return 0;
        }
        parts.push(childSb.s);
      } else {
        // #include でない行はバイト列をそのまま足す
        parts.push(bytesToStr(lineBuf, 0, n) + "\r\n");
      }
      if (i < srcSize && src[i] === CH_CR) i++;
      if (i < srcSize && src[i] === CH_NL) i++;
    }
    dst.s += parts.join("");
    return 1;
  }

  function ExpandIncludesSub(src, srcSize, currentFile, depth) {
    SbClear(gSbExpand);
    if (!ExpandIncludesInto(gSbExpand, src, srcSize, currentFile, depth)) SbClear(gSbExpand);
    gExpandResult = "";
  }

  // 実行ファイルの隣、なければカレントの Include\default\default.idx
  // （ブラウザ版には実行ファイルの場所がないので、どちらも "Include\default\default.idx" になる）
  function DefaultIncludeIdx$() {
    let p = "Include\\default\\default.idx";
    if (FileExists(p)) return p;
    p = "Include\\default\\default.idx";
    if (FileExists(p)) return p;
    return "";
  }

  // abpc が先頭に default を結合済みなら飛ばす（印は先頭近くの "Include/default"）
  function ExpandAlreadyHasDefaults() {
    const n = SbLen(gSbExpand);
    if (n < 16) return 0;
    const p = gSbExpand.s;
    let lim = n - 15;
    if (lim > 120) lim = 120;
    for (let i = 0; i <= lim; i++) {
      if (p.charCodeAt(i) === CH_I && p.charCodeAt(i + 1) === CH_LN && p.charCodeAt(i + 2) === CH_LC && p.charCodeAt(i + 3) === CH_LL &&
          p.charCodeAt(i + 7) === CH_SLASH && p.charCodeAt(i + 8) === CH_LD && p.charCodeAt(i + 9) === CH_LE && p.charCodeAt(i + 10) === CH_LF) {
        return 1;
      }
    }
    return 0;
  }

  // ソースに書いていなくても Include/default を先頭に展開する
  function PrependDefaultIncludes() {
    if (ExpandAlreadyHasDefaults()) {
      if (ABC_TIME_DEBUG !== 0) Print("time: main.prepend_default=skipped");
      return;
    }
    const idx = DefaultIncludeIdx$();
    if (idx === "") return;
    LoadFileToGlobal(idx);
    const p = gLoadPtr;
    const n = gLastLoadSize;
    if (p === null || n <= 0) return;
    SbMove(gSbSaved, gSbExpand);
    const defSb = SbNew();
    if (!ExpandIncludesInto(defSb, p, n, idx, 0)) {
      SbMove(gSbExpand, gSbSaved);
      return;
    }
    SbClear(gSbExpand);
    SbAppendSb(gSbExpand, defSb);
    SbAppendSb(gSbExpand, gSbSaved);
    SbClear(gSbSaved);
  }

  // ----- 1 行ずつコンパイル -----
  // 文の頭の言葉で振り分ける。[判定, コンパイル関数, 時間をつける先] の表（上から順に見る。元の If の並びと同じ）
  function dispatchStmt(lineStr) {
    const sw = w => StartsWithCI(lineStr, w);
    const eq = w => StrEqCI(lineStr, w);
    if (eq("end select")) return CompileEndSelect();
    if (eq("end")) {
      EmitAsm("push 0");
      EmitCallName("ExitProcess");
      gEmittedExit = 1;
      return 1;
    }
    if (sw("select case ")) return CompileSelectCase(lineStr);
    if (sw("case ")) return CompileCase(lineStr);
    if (sw("elseif ")) return CompileElseIfThen(lineStr);
    if (eq("else")) return CompileElse();
    if (eq("end if")) return CompileEndIf();
    if (eq("wend")) return CompileWend();
    if (eq("loop") || sw("loop ")) return CompileLoop(lineStr);
    if (eq("next") || sw("next ")) return CompileNext();
    if (eq("exit while")) return CompileExitWhile();
    if (eq("exit do")) return CompileExitDo();
    if (eq("exit for")) return CompileExitFor();
    if (eq("exit sub") || eq("exit function")) return CompileExitProc();
    if (eq("end sub") || eq("end function")) return CompileEndProc();
    if (eq("do") || sw("do ")) return CompileDo(lineStr);
    if (sw("while ")) return CompileWhile(lineStr);
    if (sw("for ")) return CompileFor(lineStr);
    if (sw("sub ")) return CompileProcHeader(lineStr, 0);
    if (sw("function ")) return CompileProcHeader(lineStr, 1);
    if (sw("if ")) return CompileIfThen(lineStr);
    if (sw("dim ")) return CompileDim(lineStr);
    if (sw("print ")) return CompilePrint(lineStr);
    if (sw("input ")) return CompileInput(lineStr);
    if (StartsWith(lineStr, "MessageBox(")) return CompileMessageBox(lineStr);
    if (StartsWith(lineStr, "ExitProcess(")) return CompileExitProcess(lineStr);
    if (FindOp1(lineStr, "=") > 0) return CompileAssign(lineStr);
    return null;   // 呼び出しか、分からない文
  }

  function CompileBuffer(src, srcSize) {
    gCompileOk = 0;
    const tAll = AbcTick();
    gSrcLine = 0;
    gSrcLineText = "";
    for (const sb of [gSbData, gSbText, gSbProc, gSbRt, gSbOut, gSbTmp, gSbSaved]) SbClear(sb);
    gStrCount = 0;
    gUseMsgBox = 0;
    gEmittedExit = 0;
    gUseStringRt = 0;
    gUseHostRt = 0;
    gUseInput = 0;
    gApiExternLines = "";
    gNVars = 0;
    gNSigs = 0;
    gFrameSize = 0;
    InitBuiltinConsts();
    gNameArenaUsed = 0;
    gNTypes = 0;
    gNTypeDefs = 0;
    gNFields = 0;
    gInType = 0;
    gCurType = -1;
    gLastFieldIdx = -1;
    gLabelId = 0;
    gIfSp = 0;
    gLoopSp = 0;
    gSelSp = 0;
    gSelSlotReady.fill(0);
    gInProc = 0;
    gProcName = "";
    gProcIsFunc = 0;
    let t1 = AbcTick();
    AbcTimePrint("compile.init", tAll, t1);

    let nStmt = 0;
    const t0 = AbcTick();
    const lineBuf = new Uint8Array(MAX_LINE + 1);
    const errAt = lineStr => Print("error: at line " + Trim$(Str$(gSrcLine)) + ": " + lineStr);
    let i = 0;
    while (i < srcSize) {
      const start = i;
      while (i < srcSize && src[i] !== CH_NL && src[i] !== CH_CR) i++;
      gSrcLine++;
      let lenLine = i - start;
      if (lenLine >= MAX_LINE) lenLine = MAX_LINE - 1;
      lineBuf.set(src.subarray(start, start + lenLine));
      lineBuf[lenLine] = 0;
      lenLine = PrepSourceLine(lineBuf, lenLine);
      if (lenLine > 0) {
        let stmtRest = MakeStr(lineBuf);
        while (stmtRest !== "") {
          const colonPos = FindStmtColon(stmtRest);
          let lineStr;
          if (colonPos === 0) {
            lineStr = stmtRest;
            stmtRest = "";
          } else {
            lineStr = Trim$(Left$(stmtRest, colonPos - 1));
            stmtRest = Trim$(Mid$(stmtRest, colonPos + 1, stmtRest.length - colonPos));
          }
          if (lineStr === "") continue;
          nStmt++;
          gSrcLineText = lineStr;
          if (StartsWithCI(lineStr, "#console") || StartsWithCI(lineStr, "#strict")) {
            // 読み飛ばす
          } else if (gInType !== 0) {
            const ok = StrEqCI(lineStr, "end type") ? CompileTypeEnd() : CompileTypeField(lineStr);
            if (!ok) { errAt(lineStr); return 0; }
          } else if (StartsWithCI(lineStr, "typedef ")) {
            if (!CompileTypeDef(lineStr)) { errAt(lineStr); return 0; }
          } else if (StartsWithCI(lineStr, "type ")) {
            if (!CompileTypeStart(lineStr)) { errAt(lineStr); return 0; }
          } else if (StartsWithCI(lineStr, "const ")) {
            if (!CompileConst(lineStr)) { errAt(lineStr); return 0; }
          } else {
            const r = dispatchStmt(lineStr);
            if (r === null) {
              if (InStr(1, lineStr, "(") > 1 && CompileCallStmt(lineStr)) continue;
              Print("error: unknown statement at line " + Trim$(Str$(gSrcLine)) + ": " + lineStr);
              return 0;
            }
            if (!r) { errAt(lineStr); return 0; }
          }
        }
      }
      if (i < srcSize && src[i] === CH_CR) i++;
      if (i < srcSize && src[i] === CH_NL) i++;
    }
    t1 = AbcTick();
    AbcTimePrint("compile.lines", t0, t1);
    if (ABC_TIME_DEBUG !== 0) {
      Print("time: compile.lines_info srcLines=" + Trim$(Str$(gSrcLine)) + " stmts=" + Trim$(Str$(nStmt)) + " srcBytes=" + Trim$(Str$(srcSize)));
      Print("time: compile.prep=0ms typedef/type=0ms field=0ms const=0ms other=0ms");
    }

    if (gInProc !== 0) { Print("error: unclosed Sub/Function at end of file"); return 0; }
    if (gInType !== 0) { Print("error: unclosed Type at end of file"); return 0; }
    if (gIfSp !== 0) { Print("error: unclosed If at end of file"); return 0; }
    if (gLoopSp !== 0) { Print("error: unclosed loop (While/For) at end of file"); return 0; }

    const tEmit = AbcTick();
    // メインの本文の前にプロローグ
    SbMove(gSbTmp, gSbText);
    if (gNVars > 0) {
      EmitAsm("push ebp");
      EmitAsm("mov ebp, esp");
      EmitAsm("sub esp, " + Trim$(Str$(gFrameSize)));
    }
    SbAppendSb(gSbText, gSbTmp);
    SbClear(gSbTmp);

    // プログラムの終わりには、いつも ExitProcess(0) を置く
    EmitAsm("push 0");
    EmitCallName("ExitProcess");
    gEmittedExit = 1;

    const out = gSbOut;
    const line = s => { SbAppendStr(out, s); SbAppendCRLF(out); };
    line("bits 32");
    SbAppendCRLF(out);
    line("; generated by abc (Phase5)");
    if (gUseMsgBox !== 0) line("extern _MessageBoxA@16");
    if (gApiExternLines !== "") line(gApiExternLines);
    if (gUseStringRt !== 0) {
      line("extern _lstrlenA@4");
      line("extern _lstrcpyA@8");
      line("extern _lstrcatA@8");
      line("extern _lstrcmpA@8");
      line("extern _GetProcessHeap@0");
      line("extern _HeapAlloc@12");
      line("extern _GetStdHandle@4");
      line("extern _WriteFile@20");
      if (gUseInput !== 0) line("extern _ReadFile@20");
      SbAppendCRLF(out);
    }
    line("section .data");
    if (!SbIsEmpty(gSbData)) SbAppendSb(out, gSbData);
    else line("    dummy db 0");
    SbAppendCRLF(out);
    line("section .text");
    line("    global _main");
    SbAppendCRLF(out);
    if (!SbIsEmpty(gSbProc)) SbAppendSb(out, gSbProc);
    if (!SbIsEmpty(gSbRt)) {
      SbAppendSb(out, gSbRt);
      SbAppendCRLF(out);
    }
    line("_main:");
    SbAppendSb(out, gSbText);

    t1 = AbcTick();
    AbcTimePrint("compile.emit_out", tEmit, t1);
    AbcTimePrint("compile.total", tAll, t1);
    TokFree();
    gCompileOk = 1;
    return 1;
  }

  // ===== 09-main.js — abc.abp（Main）=====
  // abc <input.abp> [output.asm] の代わりに run(vfs, inPath) を呼ぶ。出力ファイルの代わりに asm のバイト列を返す
  function Main(inPath, outPath) {
    const tMain = AbcTick();
    let t0 = AbcTick();
    LoadFileToGlobal(inPath);
    const srcBuf = gLoadPtr;
    const srcSize = gLastLoadSize;
    let t1 = AbcTick();
    AbcTimePrint("main.load", t0, t1);
    if (srcBuf === null || srcSize <= 0) {
      Print("error: cannot open input: " + inPath);
      End();
    }
    Print("loaded bytes=" + Str$(srcSize));

    t0 = AbcTick();
    ExpandIncludesSub(srcBuf, srcSize, inPath, 0);
    t1 = AbcTick();
    AbcTimePrint("main.expand_includes", t0, t1);
    if (SbIsEmpty(gSbExpand)) {
      Print("error: #include expand failed for: " + inPath);
      End();
    }
    // Include/default（WinTypes など）を、ソースに書いていなくても先頭に入れる
    t0 = AbcTick();
    PrependDefaultIncludes();
    t1 = AbcTick();
    AbcTimePrint("main.prepend_default", t0, t1);
    if (ABC_TIME_DEBUG !== 0) Print("time: main.expand_bytes=" + Trim$(Str$(SbLen(gSbExpand))));
    t0 = AbcTick();
    const exp = gSbExpand.s;
    const expBytes = new Uint8Array(exp.length);
    for (let i = 0; i < exp.length; i++) expBytes[i] = exp.charCodeAt(i);
    if (!CompileBuffer(expBytes, expBytes.length)) {
      Print("error: compile failed for: " + inPath);
      End();
    }
    t1 = AbcTick();
    AbcTimePrint("main.compile_buffer", t0, t1);
    if (gCompileOk === 0 || SbLen(gSbOut) <= 0) {
      Print("error: compile produced no asm output for: " + inPath);
      End();
    }
    t0 = AbcTick();
    Print("OK: " + inPath + " -> " + outPath + " (" + Trim$(Str$(SbLen(gSbOut))) + " bytes)");
    t1 = AbcTick();
    AbcTimePrint("main.write", t0, t1);
    AbcTimePrint("main.total", tMain, t1);
  }

  // vfs.read(path) → Uint8Array か null。戻り値 { asm: Uint8Array か null, log: 文字列の配列 }
  function run(fileSystem, inPath, outPath) {
    vfs = fileSystem;
    log = [];
    try {
      Main(inPath, outPath || inPath.replace(/\.[^.\\/]*$/, "") + ".asm");
    } catch (e) {
      if (!(e instanceof AbcEnd)) throw e;
      return { asm: null, log };
    }
    const s = gSbOut.s;
    const asm = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) asm[i] = s.charCodeAt(i);
    return { asm, log };
  }

  return { run };
  }   // createAbc

  const api = { createAbc, AbcEnd };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
