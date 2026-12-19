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

