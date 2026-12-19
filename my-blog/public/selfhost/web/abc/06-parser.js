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

