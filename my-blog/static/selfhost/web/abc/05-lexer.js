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

