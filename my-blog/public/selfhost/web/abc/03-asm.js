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

