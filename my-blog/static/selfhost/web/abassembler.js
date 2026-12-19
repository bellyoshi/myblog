// abassembler.js — abassembler.abp（abc が書いた .asm を i386 の COFF .obj にするアセンブラー）を JavaScript に移したもの
// assemble(asmBytes) は { bytes: Uint8Array（.obj の中身）, log: 文字列の配列 } を返す。
// asmBytes はファイルのバイト列そのもの（db 'あ' は CP932 のバイトのまま出したいので、文字列にしない）。
// 元のツールが Print して End するところでは AsmError を投げる（e.log にそこまでの出力が入る）。
//
// 元のソースとの対応:
//   gSbCode / gSbData（StringBuffer）     → ByteBuf（伸びる Uint8Array）
//   gNamePool + ハッシュ表（線形探索）    → Map（名前 → 記号番号）。見つかる記号は同じ
//   gLx*（1 行ぶんのトークン配列）        → lx（{kind, val, off, len} の配列）と pos
//   ParseMemReg / SplitToken などの古い文字列版の関数は、どこからも呼ばれていないので移していない
(function (root) {
  "use strict";

  class AsmError extends Error {}

  const MAX_CODE = 8388608;
  const MAX_DATA = 8388608;
  const MAX_SYMS = 8192;
  const MAX_RELOCS = 32768;
  const MAX_FIXUPS = 8192;
  const MAX_STRTAB = 131072;
  const MAX_NAMEPOOL = 262144;
  const MAX_LINE = 512;
  const MAX_LX = 512;

  const SECT_NONE = 0, SECT_TEXT = 1, SECT_DATA = 2;
  const TEXT_CHARACTERISTICS = 0x60500020;   // CNT_CODE | ALIGN_16 | MEM_EXECUTE | MEM_READ
  const DATA_CHARACTERISTICS = 0xC0500040;   // INITIALIZED_DATA | ALIGN_16 | MEM_READ | MEM_WRITE

  const IMAGE_FILE_MACHINE_I386 = 0x014C;
  const IMAGE_REL_I386_DIR32 = 6;
  const IMAGE_REL_I386_REL32 = 0x14;
  const IMAGE_SYM_UNDEFINED = 0;
  const IMAGE_SYM_CLASS_EXTERNAL = 2;
  const IMAGE_SYM_CLASS_STATIC = 3;
  const SIZEOF_COFF_HEADER = 20;
  const SIZEOF_SECTION_HEADER = 40;
  const SIZEOF_COFF_RELOCATION = 10;
  const SIZEOF_COFF_SYMBOL = 18;

  // ----- 行レキサーのトークン -----
  const LX_EOF = 0, LX_IDENT = 1, LX_NUM = 2, LX_COMMA = 3, LX_COLON = 4, LX_LBRACK = 5,
    LX_RBRACK = 6, LX_PLUS = 7, LX_MINUS = 8, LX_OP = 10, LX_REG = 11, LX_REG8 = 12, LX_REG16 = 13;

  const OP_BITS = 1, OP_SECTION = 2, OP_EXTERN = 3, OP_GLOBAL = 4, OP_DB = 5, OP_TIMES = 6,
    OP_PUSH = 7, OP_POP = 8, OP_CALL = 9, OP_RET = 10, OP_MOV = 11, OP_MOVZX = 12, OP_JMP = 13,
    OP_ADD = 14, OP_SUB = 15, OP_CMP = 16, OP_AND = 17, OP_OR = 18, OP_XOR = 19, OP_IMUL = 20,
    OP_NEG = 21, OP_DIV = 22, OP_SHR = 23, OP_SHL = 24, OP_JE = 25, OP_JNE = 26, OP_JL = 27,
    OP_JLE = 28, OP_JG = 29, OP_JGE = 30, OP_JZ = 31, OP_JNZ = 32, OP_WORD = 33, OP_DD = 34;

  // 元は H_MOV などの固定長ハッシュ（文字を 256 進で並べた数）で比べている。小文字の単語で引くのと同じ
  const REG32 = { eax: 0, ecx: 1, edx: 2, ebx: 3, esp: 4, ebp: 5, esi: 6, edi: 7 };
  const REG8 = { al: 0, cl: 1, dl: 2, bl: 3 };
  const OPS = {
    mov: OP_MOV, pop: OP_POP, ret: OP_RET, add: OP_ADD, sub: OP_SUB, cmp: OP_CMP, and: OP_AND,
    xor: OP_XOR, neg: OP_NEG, div: OP_DIV, shr: OP_SHR, shl: OP_SHL, jmp: OP_JMP, jle: OP_JLE,
    jge: OP_JGE, jne: OP_JNE, jnz: OP_JNZ, db: OP_DB, dd: OP_DD, je: OP_JE, jz: OP_JZ, jl: OP_JL,
    jg: OP_JG, or: OP_OR, bits: OP_BITS, call: OP_CALL, push: OP_PUSH, imul: OP_IMUL, word: OP_WORD,
    times: OP_TIMES, movzx: OP_MOVZX, extern: OP_EXTERN, global: OP_GLOBAL, section: OP_SECTION,
  };

  // ----- CharUtils / Utils -----
  const isDigit = c => c >= 48 && c <= 57;
  const isUpper = c => c >= 65 && c <= 90;
  const isLower = c => c >= 97 && c <= 122;
  const isAlphabet = c => isUpper(c) || isLower(c);
  const isHexDigit = c => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
  const isSpace = c => c === 32 || c === 9 || c === 13 || c === 10;
  const toLowerChar = c => (isUpper(c) ? c + 32 : c);
  const isIdentStart = c => isAlphabet(c) || c === 95 || c === 46 || c === 64 || c === 36;   // _ . @ $
  const isIdentChar = c => isIdentStart(c) || isDigit(c);
  const hex2 = b => b.toString(16).toUpperCase().padStart(2, "0");
  // バイト列 → 1 バイト 1 文字の文字列（記号の名前やエラーの表示に使う）
  const bytesStr = (p, off, n) => String.fromCharCode.apply(null, p.subarray(off, off + n));

  // 伸びるバイト列（StringBuffer の代わり）
  class ByteBuf {
    constructor() { this.p = new Uint8Array(4096); this.len = 0; }
    ensure(n) {
      if (n <= this.p.length) return;
      let cap = this.p.length;
      while (cap < n) cap *= 2;
      const q = new Uint8Array(cap);
      q.set(this.p.subarray(0, this.len));
      this.p = q;
    }
    push(b) { this.ensure(this.len + 1); this.p[this.len++] = b & 0xFF; }
    zeros(n) { this.ensure(this.len + n); this.p.fill(0, this.len, this.len + n); this.len += n; }
    bytes() { return this.p.subarray(0, this.len); }
  }

  // 元の数の読み方（Long の 32 ビットで折り返す）
  function parseImmBytes(p, off, n) {
    let sign = 1, i = 0, v = 0, hexMode = false;
    if (n <= 0) return 0;
    if (p[off] === 45) { sign = -1; i = 1; }
    else if (p[off] === 43) i = 1;
    if (i + 1 < n && p[off + i] === 48 && (p[off + i + 1] === 120 || p[off + i + 1] === 88)) { i += 2; hexMode = true; }
    else if (i + 1 < n && p[off + i] === 38 && (p[off + i + 1] === 72 || p[off + i + 1] === 104)) { i += 2; hexMode = true; }
    for (; i < n; i++) {
      const c = p[off + i];
      if (hexMode) {
        v = Math.imul(v, 16);
        if (isDigit(c)) v = (v + (c - 48)) | 0;
        else if (isLower(c) && c <= 102) v = (v + (c - 97 + 10)) | 0;
        else if (isUpper(c) && c <= 70) v = (v + (c - 65 + 10)) | 0;
      } else {
        v = (Math.imul(v, 10) + (c - 48)) | 0;
      }
    }
    return Math.imul(v, sign);
  }

  function isNumericTokenBytes(p, off, n) {
    let i = 0;
    if (n <= 0) return false;
    if (p[off] === 45 || p[off] === 43) { i = 1; if (n === 1) return false; }
    const hexPrefix =
      (i + 1 < n && p[off + i] === 48 && (p[off + i + 1] === 120 || p[off + i + 1] === 88)) ||
      (i + 1 < n && p[off + i] === 38 && (p[off + i + 1] === 72 || p[off + i + 1] === 104));
    if (hexPrefix) {
      i += 2;
      if (i >= n) return false;
      for (; i < n; i++) if (!isHexDigit(p[off + i])) return false;
      return true;
    }
    for (; i < n; i++) if (!isDigit(p[off + i])) return false;
    return true;
  }

  function assemble(src) {
    const log = [];
    const Print = s => log.push(s);
    const fail = msg => { Print(msg); const e = new AsmError(msg); e.log = log; throw e; };

    // ----- 記号 -----
    // kind: 0 = 未定義（extern）, 1 = 定義済み（ラベル）
    const symName = [], symValue = [], symSection = [], symKind = [], symGlobal = [];
    const symIndex = new Map();
    let namePoolSize = 0;

    // ----- 再配置（.text）と、前方ジャンプの後埋め -----
    const relVA = [], relSym = [], relType = [];
    const fixOff = [], fixSym = [];

    let curSect = SECT_NONE;
    const sbCode = new ByteBuf(), sbData = new ByteBuf();

    // ----- 1 行ぶんのトークン -----
    let lxP = null, lxN = 0, lx = [], pos = 0;
    const K = i => lx[i].kind;
    const V = i => lx[i].val;
    const LexText = i => bytesStr(lxP, lx[i].off, Math.min(lx[i].len, MAX_LINE - 1));

    // ===== 記号表 =====
    function AddSymbolBytes(name) {
      const found = symIndex.get(name);
      if (found !== undefined) return found;
      if (symName.length >= MAX_SYMS) fail("too many symbols");
      if (name.length <= 0) fail("empty symbol");
      if (namePoolSize + name.length > MAX_NAMEPOOL) fail("symbol name pool overflow");
      const idx = symName.length;
      symName.push(name);
      namePoolSize += name.length;
      symValue.push(0);
      symSection.push(IMAGE_SYM_UNDEFINED);
      symKind.push(0);
      symGlobal.push(0);
      symIndex.set(name, idx);
      return idx;
    }
    function AddSymbolLex(tok) {
      if (lx[tok].len <= 0) fail("empty symbol");
      return AddSymbolBytes(bytesStr(lxP, lx[tok].off, lx[tok].len));
    }

    // ===== 出力 =====
    function EmitByte(b) {
      if (curSect === SECT_TEXT) {
        if (sbCode.len + 1 > MAX_CODE) fail("code too large");
        sbCode.push(b);
      } else if (curSect === SECT_DATA) {
        if (sbData.len + 1 > MAX_DATA) fail("data too large");
        sbData.push(b);
      } else {
        fail("emit outside section");
      }
    }
    function textOnly(n) {
      if (curSect !== SECT_TEXT) fail("emit only in .text");
      if (sbCode.len + n > MAX_CODE) fail("code too large");
    }
    function Emit2(b0, b1) { textOnly(2); sbCode.push(b0); sbCode.push(b1); }
    function Emit3(b0, b1, b2) { textOnly(3); sbCode.push(b0); sbCode.push(b1); sbCode.push(b2); }
    function pushDword(v) { sbCode.push(v); sbCode.push(v >> 8); sbCode.push(v >> 16); sbCode.push(v >> 24); }
    function EmitOpImm32(op, imm) { textOnly(5); sbCode.push(op); pushDword(imm); }
    function EmitDword(v) {
      if (curSect !== SECT_TEXT) fail("EmitDword only in .text");
      if (sbCode.len + 4 > MAX_CODE) fail("code too large");
      pushDword(v);
    }
    function EmitZeros(n) {
      if (n <= 0) return;
      if (curSect !== SECT_DATA) fail("times/db zeros only in .data");
      if (sbData.len + n > MAX_DATA) fail("data too large");
      sbData.zeros(n);
    }
    function PatchDword(off, v) {
      if (off < 0 || off + 4 > sbCode.len) fail("patch out of range");
      const p = sbCode.p;
      p[off] = v & 0xFF; p[off + 1] = (v >> 8) & 0xFF; p[off + 2] = (v >> 16) & 0xFF; p[off + 3] = (v >> 24) & 0xFF;
    }

    function AddReloc(va, sym, type) {
      if (relVA.length >= MAX_RELOCS) fail("too many relocations");
      relVA.push(va); relSym.push(sym); relType.push(type);
    }
    function AddFixup(off, sym) {
      if (fixOff.length >= MAX_FIXUPS) fail("too many fixups");
      fixOff.push(off); fixSym.push(sym);
    }
    function ResolveFixups() {
      for (let i = 0; i < fixOff.length; i++) {
        const idx = fixSym[i];
        if (symKind[idx] !== 1 || symSection[idx] !== SECT_TEXT) fail("undefined jump label: " + symName[idx]);
        PatchDword(fixOff[i], (symValue[idx] - (fixOff[i] + 4)) | 0);
      }
    }

    // ===== 命令ごとの出力 =====
    function EmitPushImm(imm) {
      if (curSect !== SECT_TEXT) fail("push only in .text");
      if (imm >= -128 && imm <= 127) Emit2(0x6A, imm & 0xFF);   // 6A ib
      else EmitOpImm32(0x68, imm);                              // 68 id
    }
    function EmitPushReg(reg) {
      if (curSect !== SECT_TEXT) fail("push only in .text");
      if (reg < 0 || reg > 7) fail("bad register for push");
      EmitByte(0x50 + reg);
    }
    function EmitPushSymLex(tok) {
      if (curSect !== SECT_TEXT) fail("push only in .text");
      const idx = AddSymbolLex(tok);
      EmitByte(0x68);
      AddReloc(sbCode.len, idx, IMAGE_REL_I386_DIR32);
      EmitDword(0);
    }
    function EmitCallLex(tok) {
      if (curSect !== SECT_TEXT) fail("call only in .text");
      const idx = AddSymbolLex(tok);
      EmitByte(0xE8);
      AddReloc(sbCode.len, idx, IMAGE_REL_I386_REL32);
      EmitDword(0);
    }
    function EmitRet(imm, hasImm) {
      if (curSect !== SECT_TEXT) fail("ret only in .text");
      if (!hasImm) EmitByte(0xC3);
      else Emit3(0xC2, imm & 0xFF, Math.trunc(imm / 256) & 0xFF);
    }
    // 後ろ向きのジャンプはすぐ計算、前向きは後埋め
    function emitRel32To(idx) {
      if (symKind[idx] === 1 && symSection[idx] === SECT_TEXT) {
        EmitDword((symValue[idx] - (sbCode.len + 4)) | 0);
      } else {
        AddFixup(sbCode.len, idx);
        EmitDword(0);
      }
    }
    function EmitJmpLabelLex(tok) {
      if (curSect !== SECT_TEXT) fail("jmp only in .text");
      const idx = AddSymbolLex(tok);
      EmitByte(0xE9);
      emitRel32To(idx);
    }
    function EmitJccLabelLex(cc, tok) {
      const idx = AddSymbolLex(tok);
      Emit2(0x0F, cc);
      emitRel32To(idx);
    }
    function EmitPopReg(reg) {
      if (curSect !== SECT_TEXT) fail("pop only in .text");
      EmitByte(0x58 + reg);
    }
    const EmitModRM_RR = (regField, rm) => EmitByte(0xC0 + regField * 8 + rm);
    // [ebp+disp] の ModRM
    function EmitModRM_Ebp(regField, disp) {
      if (disp >= -128 && disp <= 127) Emit2(0x40 + regField * 8 + 5, disp & 0xFF);
      else { EmitByte(0x80 + regField * 8 + 5); EmitDword(disp); }
    }
    const EmitMovRegReg = (dst, src) => Emit2(0x8B, 0xC0 + dst * 8 + src);
    function EmitMovRegImm(reg, imm) {
      if (curSect !== SECT_TEXT) fail("mov only in .text");
      EmitOpImm32(0xB8 + reg, imm);
    }
    function EmitMovRegSymLex(reg, tok) {
      if (curSect !== SECT_TEXT) fail("mov only in .text");
      const idx = AddSymbolLex(tok);
      EmitByte(0xB8 + reg);
      AddReloc(sbCode.len, idx, IMAGE_REL_I386_DIR32);
      EmitDword(0);
    }
    function EmitMovRegMemEbp(dst, disp) { EmitByte(0x8B); EmitModRM_Ebp(dst, disp); }
    function EmitMovMemEbpReg(disp, src) { EmitByte(0x89); EmitModRM_Ebp(src, disp); }
    function EmitMovMemEbpImm(disp, imm) { EmitByte(0xC7); EmitModRM_Ebp(0, disp); EmitDword(imm); }
    // [reg] の形（mod=00）。ebp / esp は特別な意味になるので使えない
    const noEbpEsp = (base, msg) => { if (base === 5 || base === 4) fail(msg); };
    function EmitMovRegMemReg(dst, base) { noEbpEsp(base, "mov [ebp]/[esp] needs displacement form"); Emit2(0x8B, dst * 8 + base); }
    function EmitMovMemRegReg(base, src) { noEbpEsp(base, "mov [ebp]/[esp] needs displacement form"); Emit2(0x89, src * 8 + base); }
    function EmitMovzxRegMemReg(dst, base) { noEbpEsp(base, "movzx [ebp]/[esp] not supported"); Emit3(0x0F, 0xB6, dst * 8 + base); }
    function EmitMovzxWordRegMemReg(dst, base) { noEbpEsp(base, "movzx word [ebp]/[esp] not supported"); Emit3(0x0F, 0xB7, dst * 8 + base); }
    function EmitMovMemReg8(base, r8) { noEbpEsp(base, "mov r8 to [ebp]/[esp] not supported"); Emit2(0x88, r8 * 8 + base); }
    function EmitMovMemRegAx(base) { noEbpEsp(base, "mov ax to [ebp]/[esp] not supported"); Emit3(0x66, 0x89, base); }

    // op: 0=add 1=or 4=and 5=sub 6=xor 7=cmp
    function EmitArithRegImm(op, reg, imm) {
      if (reg === 0 && (imm < -128 || imm > 127)) {
        // eax 専用の短い形: 05 / 2D / 3D
        if (op === 0) EmitByte(0x05);
        else if (op === 5) EmitByte(0x2D);
        else if (op === 7) EmitByte(0x3D);
        else { EmitByte(0x81); EmitModRM_RR(op, reg); EmitDword(imm); return; }
        EmitDword(imm);
      } else if (imm >= -128 && imm <= 127) {
        Emit3(0x83, 0xC0 + op * 8 + reg, imm & 0xFF);
      } else {
        Emit2(0x81, 0xC0 + op * 8 + reg);
        EmitDword(imm);
      }
    }
    const EmitArithRegReg = (op, dst, src) => Emit2(op * 8 + 1, 0xC0 + src * 8 + dst);
    const EmitImulRegReg = (dst, src) => Emit3(0x0F, 0xAF, 0xC0 + dst * 8 + src);

    function EmitTimesDbLex() {
      if (K(pos) !== LX_NUM) fail("times: bad count");
      const cnt = V(pos);
      pos++;
      if (cnt < 0) fail("times: negative count");
      if (K(pos) !== LX_OP || V(pos) !== OP_DB) fail("times: only db supported");
      pos++;
      if (K(pos) !== LX_NUM) fail("times: only numeric db supported");
      const imm = V(pos) & 0xFF;
      if (imm === 0) EmitZeros(cnt);
      else for (let i = 0; i < cnt; i++) EmitByte(imm);
    }

    // dd 0, 1, ...
    function EmitDdBytes(p, off, n) {
      if (curSect !== SECT_DATA) fail("dd only in .data");
      let i = 0;
      while (i < n) {
        while (i < n && (isSpace(p[off + i]) || p[off + i] === 44)) i++;
        if (i >= n) break;
        const start = i;
        while (i < n && p[off + i] !== 44 && !isSpace(p[off + i])) i++;
        if (!isNumericTokenBytes(p, off + start, i - start)) fail("dd: bad operand");
        const imm = parseImmBytes(p, off + start, i - start);
        EmitByte(imm); EmitByte(imm >> 8); EmitByte(imm >> 16); EmitByte(imm >> 24);
      }
    }
    // db 'Hello', 0  … 引用符の中はバイトのまま
    function EmitDbBytes(p, off, n) {
      if (curSect !== SECT_DATA) fail("db only in .data");
      let i = 0;
      while (i < n) {
        while (i < n && (isSpace(p[off + i]) || p[off + i] === 44)) i++;
        if (i >= n) break;
        const c = p[off + i];
        if (c === 39 || c === 34) {
          const quote = c;
          i++;
          while (i < n && p[off + i] !== quote) { EmitByte(p[off + i]); i++; }
          if (i >= n) fail("unterminated string in db");
          i++;
        } else {
          const start = i;
          while (i < n && p[off + i] !== 44 && !isSpace(p[off + i])) i++;
          if (!isNumericTokenBytes(p, off + start, i - start)) fail("db: bad operand");
          EmitByte(parseImmBytes(p, off + start, i - start) & 0xFF);
        }
      }
    }

    function DefineLabelLex(tok) {
      if (curSect === SECT_NONE) fail("label outside section: " + LexText(tok));
      const idx = AddSymbolLex(tok);
      if (symKind[idx] === 1) fail("duplicate label: " + LexText(tok));
      symKind[idx] = 1;
      symSection[idx] = curSect;
      symValue[idx] = curSect === SECT_TEXT ? sbCode.len : sbData.len;
    }

    // ===== 行レキサー =====
    function LexLine(p, n) {
      lxP = p;
      lxN = n;
      lx = [];
      pos = 0;
      const add = (kind, val, off, len) => lx.push({ kind, val, off, len });
      let i = 0;
      while (i < n) {
        if (lx.length >= MAX_LX - 1) fail("too many tokens on line");
        while (i < n) {
          const c = p[i];
          if (c !== 32 && c !== 9 && c !== 13 && c !== 10) break;
          i++;
        }
        if (i >= n) break;
        let c = p[i];
        if (c === 59) break;   // ;

        if (c === 44 || c === 58 || c === 91 || c === 93 || c === 43 || (c === 45 && (i + 1 >= n || !isDigit(p[i + 1])))) {
          const kind = c === 44 ? LX_COMMA : c === 58 ? LX_COLON : c === 91 ? LX_LBRACK
            : c === 93 ? LX_RBRACK : c === 43 ? LX_PLUS : LX_MINUS;
          add(kind, 0, i, 1);
          i++;
        } else if (c === 39 || c === 34) {
          break;   // 文字列は db が行の残りをそのまま読む
        } else if (isDigit(c) || c === 45 || c === 43 || c === 38) {
          const start = i;
          let sign = 1, v = 0, hexMode = false;
          if (c === 45) { sign = -1; i++; }
          else if (c === 43) i++;
          if (i + 1 < n && p[i] === 48 && (p[i + 1] === 120 || p[i + 1] === 88)) { i += 2; hexMode = true; }
          else if (i + 1 < n && p[i] === 38 && (p[i + 1] === 72 || p[i + 1] === 104)) { i += 2; hexMode = true; }
          if (hexMode) {
            if (i >= n) fail("bad hex immediate");
            while (i < n) {
              c = p[i];
              if (isDigit(c)) v = (Math.imul(v, 16) + (c - 48)) | 0;
              else if (isLower(c) && c <= 102) v = (Math.imul(v, 16) + (c - 87)) | 0;
              else if (isUpper(c) && c <= 70) v = (Math.imul(v, 16) + (c - 55)) | 0;
              else break;
              i++;
            }
          } else {
            if (i >= n || !isDigit(p[i])) fail("bad immediate");
            while (i < n && isDigit(p[i])) { v = (Math.imul(v, 10) + (p[i] - 48)) | 0; i++; }
          }
          add(LX_NUM, Math.imul(v, sign), start, i - start);
        } else if (isIdentStart(c)) {
          const start = i;
          i++;
          while (i < n && isIdentChar(p[i])) i++;
          const ln = i - start;
          let word = "";
          if (ln <= 7) for (let k = start; k < i; k++) word += String.fromCharCode(toLowerChar(p[k]));
          if (ln === 2 && word in REG8) add(LX_REG8, REG8[word], start, ln);
          else if (ln === 2 && word === "ax") add(LX_REG16, 16, start, ln);
          else if (ln === 3 && word in REG32) add(LX_REG, REG32[word], start, ln);
          else if (word !== "" && Object.prototype.hasOwnProperty.call(OPS, word)) add(LX_OP, OPS[word], start, ln);
          else add(LX_IDENT, 0, start, ln);
        } else {
          fail("unexpected char in asm");
        }
      }
      add(LX_EOF, 0, i, 0);
    }

    // [reg] / [reg+disp] / [reg-disp]
    function LexMem() {
      const m = { ok: false, reg: -1, disp: 0, hasDisp: false };
      if (K(pos) !== LX_LBRACK) return m;
      pos++;
      if (K(pos) !== LX_REG) return m;
      m.reg = V(pos);
      pos++;
      if (K(pos) === LX_PLUS || K(pos) === LX_MINUS) {
        const sign = K(pos) === LX_PLUS ? 1 : -1;
        pos++;
        if (K(pos) !== LX_NUM) return m;
        m.disp = Math.imul(V(pos), sign);
        m.hasDisp = true;
        pos++;
      } else if (K(pos) === LX_NUM) {
        // [ebp-4] は '-' が数の方に入る
        m.disp = V(pos);
        m.hasDisp = true;
        pos++;
      }
      if (K(pos) !== LX_RBRACK) return m;
      pos++;
      m.ok = true;
      return m;
    }

    const JCC = { [OP_JE]: 0x84, [OP_JZ]: 0x84, [OP_JNE]: 0x85, [OP_JNZ]: 0x85, [OP_JL]: 0x8C, [OP_JLE]: 0x8E, [OP_JG]: 0x8F, [OP_JGE]: 0x8D };
    const ARITH = { [OP_ADD]: 0, [OP_OR]: 1, [OP_AND]: 4, [OP_SUB]: 5, [OP_XOR]: 6, [OP_CMP]: 7 };

    function needComma(msg) {
      if (K(pos) !== LX_COMMA) fail(msg);
      pos++;
    }

    function AssembleLineBuf(p, n) {
      if (n <= 0) return;
      LexLine(p, n);
      if (K(pos) === LX_EOF) return;

      // label: / label: 命令
      if (K(pos) === LX_IDENT && K(pos + 1) === LX_COLON) {
        if (lx[pos].len <= 0) fail("empty label");
        DefineLabelLex(pos);
        pos += 2;
        if (K(pos) === LX_EOF) return;
      }
      // label db/dd ... / label times ...（コロンなし）
      if (K(pos) === LX_IDENT && K(pos + 1) === LX_OP) {
        const o = V(pos + 1);
        if (o === OP_DB || o === OP_DD || o === OP_TIMES) { DefineLabelLex(pos); pos++; }
      }

      if (K(pos) !== LX_OP) fail("unsupported instruction: " + LexText(pos));
      const op = V(pos);
      pos++;

      switch (op) {
        case OP_BITS:
          return;
        case OP_SECTION: {
          if (K(pos) !== LX_IDENT) fail("unsupported section");
          const t = lx[pos].len === 5 ? bytesStr(lxP, lx[pos].off, 5) : "";
          const low = t[0] === "." ? "." + t.slice(1).toLowerCase() : "";
          if (low === ".text") curSect = SECT_TEXT;
          else if (low === ".data") curSect = SECT_DATA;
          else fail("unsupported section: " + LexText(pos));
          return;
        }
        case OP_EXTERN:
        case OP_GLOBAL: {
          if (K(pos) !== LX_IDENT) fail("extern/global needs a name");
          symGlobal[AddSymbolLex(pos)] = 1;
          return;
        }
        case OP_DB:
        case OP_DD: {
          const tailOff = lx[pos].off;
          (op === OP_DB ? EmitDbBytes : EmitDdBytes)(lxP, tailOff, lxN - tailOff);
          return;
        }
        case OP_TIMES:
          EmitTimesDbLex();
          return;
        case OP_PUSH:
          if (K(pos) === LX_NUM) EmitPushImm(V(pos));
          else if (K(pos) === LX_REG) EmitPushReg(V(pos));
          else if (K(pos) === LX_IDENT) EmitPushSymLex(pos);
          else fail("push needs an operand");
          return;
        case OP_POP:
          if (K(pos) !== LX_REG) fail("pop: register required");
          EmitPopReg(V(pos));
          return;
        case OP_CALL:
          if (K(pos) !== LX_IDENT) fail("call needs a symbol");
          EmitCallLex(pos);
          return;
        case OP_RET:
          if (K(pos) === LX_EOF) EmitRet(0, false);
          else if (K(pos) === LX_NUM) EmitRet(V(pos), true);
          else fail("ret: bad operand");
          return;
        case OP_MOVZX: {
          if (K(pos) !== LX_REG) fail("movzx: bad dest");
          const reg = V(pos);
          pos++;
          needComma("movzx needs two operands");
          let isWord = false;
          if (K(pos) === LX_OP && V(pos) === OP_WORD) { isWord = true; pos++; }
          const m = LexMem();
          if (!m.ok || m.hasDisp) fail("movzx: need mem [reg]");
          if (isWord) EmitMovzxWordRegMemReg(reg, m.reg);
          else EmitMovzxRegMemReg(reg, m.reg);
          return;
        }
        case OP_MOV: {
          const savedPos = pos;
          if (K(pos) === LX_REG) {
            const reg = V(pos);
            pos++;
            needComma("mov needs two operands");
            if (K(pos) === LX_NUM) { EmitMovRegImm(reg, V(pos)); return; }
            if (K(pos) === LX_REG) { EmitMovRegReg(reg, V(pos)); return; }
            const m = LexMem();   // 失敗しても pos は進んだまま（元のとおり）
            if (m.ok) {
              if (m.hasDisp) {
                if (m.reg !== 5) fail("mov: disp only for [ebp]");
                EmitMovRegMemEbp(reg, m.disp);
              } else {
                EmitMovRegMemReg(reg, m.reg);
              }
            } else if (K(pos) === LX_IDENT) {
              EmitMovRegSymLex(reg, pos);
            } else {
              fail("mov: bad src");
            }
            return;
          }
          const m = LexMem();
          if (m.ok) {
            needComma("mov needs two operands");
            if (m.hasDisp) {
              if (m.reg !== 5) fail("mov: disp only for [ebp]");
              if (K(pos) === LX_REG) EmitMovMemEbpReg(m.disp, V(pos));
              else if (K(pos) === LX_NUM) EmitMovMemEbpImm(m.disp, V(pos));
              else fail("mov: bad src for mem");
            } else {
              if (K(pos) === LX_REG8) EmitMovMemReg8(m.reg, V(pos));
              else if (K(pos) === LX_REG16) EmitMovMemRegAx(m.reg);
              else if (K(pos) === LX_REG) EmitMovMemRegReg(m.reg, V(pos));
              else fail("mov: bad src for [reg]");
            }
            return;
          }
          fail("mov: unsupported dest '" + LexText(savedPos) + "'");
          return;
        }
        case OP_ADD: case OP_SUB: case OP_CMP: case OP_AND: case OP_OR: case OP_XOR: {
          if (K(pos) !== LX_REG) fail("arith: dest must be register");
          const reg = V(pos);
          pos++;
          needComma("arith needs two operands");
          if (K(pos) === LX_NUM) EmitArithRegImm(ARITH[op], reg, V(pos));
          else if (K(pos) === LX_REG) EmitArithRegReg(ARITH[op], reg, V(pos));
          else fail("arith: bad src");
          return;
        }
        case OP_NEG:
          if (K(pos) !== LX_REG) fail("neg: register required");
          EmitByte(0xF7);
          EmitModRM_RR(3, V(pos));
          return;
        case OP_DIV:
          if (K(pos) !== LX_REG) fail("div: register required");
          EmitByte(0xF7);
          EmitModRM_RR(6, V(pos));
          return;
        case OP_SHR:
        case OP_SHL: {
          if (K(pos) !== LX_REG) fail("shift: dest must be register");
          const reg = V(pos);
          pos++;
          needComma("shift needs two operands");
          if (K(pos) !== LX_NUM) fail("shift: imm count required");
          EmitByte(0xC1);
          EmitModRM_RR(op === OP_SHR ? 5 : 4, reg);
          EmitByte(V(pos) & 0xFF);
          return;
        }
        case OP_IMUL: {
          if (K(pos) !== LX_REG) fail("imul: registers required");
          const reg = V(pos);
          pos++;
          needComma("imul needs two operands");
          if (K(pos) !== LX_REG) fail("imul: registers required");
          EmitImulRegReg(reg, V(pos));
          return;
        }
        case OP_JMP:
          if (K(pos) !== LX_IDENT) fail("jmp needs a label");
          EmitJmpLabelLex(pos);
          return;
      }
      if (op in JCC) {
        if (K(pos) !== LX_IDENT) fail("jcc needs a label");
        EmitJccLabelLex(JCC[op], pos);
        return;
      }
      fail("unsupported instruction");
    }

    // 行に分けて 1 行ずつ。行は MAX_LINE - 1 バイトで切る（元のとおり）
    function AssembleBuffer(src) {
      const n = src.length;
      let i = 0;
      while (i < n) {
        const start = i;
        while (i < n && src[i] !== 10 && src[i] !== 13) i++;
        const lenLine = Math.min(i - start, MAX_LINE - 1);
        AssembleLineBuf(src.subarray(start, start + lenLine), lenLine);
        if (i < n && src[i] === 13) i++;
        if (i < n && src[i] === 10) i++;
      }
      ResolveFixups();
    }

    // ===== COFF を組み立てる =====
    // header + section headers + .text + .text の再配置 + [.data] + 記号表 + 文字列表
    function BuildObj() {
      const codeSize = sbCode.len, dataSize = sbData.len, nSyms = symName.length, nRel = relVA.length;
      const nSect = dataSize > 0 ? 2 : 1;
      let strNeed = 4;
      for (const nm of symName) if (nm.length > 8) strNeed += nm.length + 1;

      const sectHdrOff = SIZEOF_COFF_HEADER;
      const textRawOff = sectHdrOff + nSect * SIZEOF_SECTION_HEADER;
      const textRelOff = textRawOff + codeSize;
      const dataRawOff = textRelOff + nRel * SIZEOF_COFF_RELOCATION;
      const symOff = dataSize > 0 ? dataRawOff + dataSize : dataRawOff;
      const outSize = symOff + nSyms * SIZEOF_COFF_SYMBOL + strNeed;

      const p = new Uint8Array(outSize);
      const v = new DataView(p.buffer);
      const W = (off, x) => v.setUint16(off, x & 0xFFFF, true);
      const D = (off, x) => v.setUint32(off, x >>> 0, true);
      const putName = (off, s) => { for (let i = 0; i < s.length; i++) p[off + i] = s.charCodeAt(i); };

      W(0, IMAGE_FILE_MACHINE_I386);
      W(2, nSect);
      D(8, symOff);
      D(12, nSyms);

      putName(sectHdrOff, ".text");
      D(sectHdrOff + 16, codeSize);
      D(sectHdrOff + 20, textRawOff);
      D(sectHdrOff + 24, nRel > 0 ? textRelOff : 0);
      W(sectHdrOff + 32, nRel);
      D(sectHdrOff + 36, TEXT_CHARACTERISTICS);
      if (dataSize > 0) {
        const s = sectHdrOff + SIZEOF_SECTION_HEADER;
        putName(s, ".data");
        D(s + 16, dataSize);
        D(s + 20, dataRawOff);
        D(s + 36, DATA_CHARACTERISTICS);
      }

      p.set(sbCode.bytes(), textRawOff);
      for (let i = 0; i < nRel; i++) {
        const r = textRelOff + i * SIZEOF_COFF_RELOCATION;
        D(r, relVA[i]);
        D(r + 4, relSym[i]);
        W(r + 8, relType[i]);
      }
      if (dataSize > 0) p.set(sbData.bytes(), dataRawOff);

      // 記号表と文字列表（8 バイトを超える名前は文字列表へ）
      const strTabOff = symOff + nSyms * SIZEOF_COFF_SYMBOL;
      let strTabSize = 4;
      for (let i = 0; i < nSyms; i++) {
        const s = symOff + i * SIZEOF_COFF_SYMBOL;
        const nm = symName[i];
        if (nm.length <= 8) {
          putName(s, nm);
        } else {
          if (strTabSize + nm.length + 1 > MAX_STRTAB) fail("string table overflow");
          putName(strTabOff + strTabSize, nm);
          D(s + 4, strTabSize);
          strTabSize += nm.length + 1;
        }
        D(s + 8, symValue[i]);
        W(s + 12, symSection[i]);
        p[s + 16] = symKind[i] === 0 || symGlobal[i] !== 0 ? IMAGE_SYM_CLASS_EXTERNAL : IMAGE_SYM_CLASS_STATIC;
      }
      D(strTabOff, strTabSize);
      return p;
    }

    // ===== メイン =====
    if (src.length <= 0) fail("cannot open: (empty input)");
    AssembleBuffer(src);
    if (sbCode.len === 0) fail("no code generated");

    const bytes = BuildObj();
    const dump = (label, b) => {
      let line = label;
      for (let i = 0; i < b.length; i++) {
        if (i >= 64) { line += " ..."; break; }
        line += " " + hex2(b[i]);
      }
      return line;
    };
    Print("text=" + sbCode.len + "  data=" + sbData.len + "  relocs=" + relVA.length + "  syms=" + symName.length + "  obj=" + bytes.length);
    Print(dump("text:", sbCode.bytes()));
    if (sbData.len > 0) Print(dump("data:", sbData.bytes()));
    return { bytes, log };
  }

  const api = { assemble, AsmError };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
