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

