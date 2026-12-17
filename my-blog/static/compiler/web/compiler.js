// compiler.js — ミニBASIC コンパイラー（mbc.abp を JavaScript に移したもの）
// compile(src) は { bytes: Uint8Array（exe の中身）, codeSize } を返す。
// 書き間違いがあると CompileError を投げる。
class CompileError extends Error {}

function compile(src) {
  // ----- 字句解析 -----
  const TK_EOF = 0, TK_NL = 1, TK_NUM = 2, TK_VAR = 3, TK_KEY = 4, TK_SYM = 5;
  const toks = [];
  const add = (kind, text, line) => toks.push({ kind, text, line, num: kind === TK_NUM ? BigInt(text) : 0n });
  const isDigit = c => c >= "0" && c <= "9";
  const isAlpha = c => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z");
  let i = 0, lno = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\r") i++;
    else if (c === "\n") { add(TK_NL, "", lno); lno++; i++; }
    else if (c === "'") { while (i < src.length && src[i] !== "\n") i++; }
    else if (isDigit(c)) { let w = ""; while (i < src.length && isDigit(src[i])) w += src[i++]; add(TK_NUM, w, lno); }
    else if (isAlpha(c)) {
      let w = ""; while (i < src.length && isAlpha(src[i])) w += src[i++];
      w = w.toLowerCase();
      add(w.length === 1 ? TK_VAR : TK_KEY, w, lno);
    } else {
      const w = src.substr(i, 2);
      if (w === "<>" || w === "<=" || w === ">=") { add(TK_SYM, w, lno); i += 2; }
      else if ("+-*/()=<>".includes(c)) { add(TK_SYM, c, lno); i++; }
      else throw new CompileError(`エラー（${lno} 行目）: 使えない文字 ${c}`);
    }
  }
  add(TK_NL, "", lno);
  add(TK_EOF, "", lno);

  // ----- 構文解析 -----
  let pos = 0;
  const tk = () => toks[pos];
  const fail = msg => { throw new CompileError(`エラー（${tk().line} 行目）: ${msg}`); };
  const peek = text => (tk().kind === TK_SYM || tk().kind === TK_KEY) && tk().text === text;
  const expect = text => { if (!peek(text)) fail(text + " がありません"); pos++; };

  const parseExpr = () => parseCompare();
  function parseCompare() {
    let left = parseAdd();
    const op = tk().text;
    if (tk().kind === TK_SYM && ["=", "<>", "<", ">", "<=", ">="].includes(op)) {
      pos++;
      left = { kind: "bin", op, a: left, b: parseAdd() };
    }
    return left;
  }
  function parseAdd() {
    let left = parseMul();
    while (peek("+") || peek("-")) { const op = tk().text; pos++; left = { kind: "bin", op, a: left, b: parseMul() }; }
    return left;
  }
  function parseMul() {
    let left = parseUnary();
    while (peek("*") || peek("/") || peek("mod")) { const op = tk().text; pos++; left = { kind: "bin", op, a: left, b: parseUnary() }; }
    return left;
  }
  function parseUnary() {
    let neg = 0;
    while (peek("-")) { pos++; neg++; }
    let nd = parsePrimary();
    for (let k = 0; k < neg; k++) nd = { kind: "neg", a: nd };
    return nd;
  }
  function parsePrimary() {
    if (tk().kind === TK_NUM) { const nd = { kind: "num", val: tk().num }; pos++; return nd; }
    if (tk().kind === TK_VAR) { const nd = { kind: "var", val: tk().text.charCodeAt(0) - 97 }; pos++; return nd; }
    if (peek("(")) { pos++; const nd = parseExpr(); expect(")"); return nd; }
    fail("式がありません");
  }
  const skipNewLines = () => { while (tk().kind === TK_NL) pos++; };
  function parseBlock(stop1, stop2) {
    const list = [];
    skipNewLines();
    while (tk().kind !== TK_EOF && !peek(stop1) && !peek(stop2)) {
      list.push(parseStatement());
      if (tk().kind !== TK_NL) fail("文のあとに余計なものがあります");
      skipNewLines();
    }
    return list;
  }
  function parseStatement() {
    if (peek("print")) { pos++; return { kind: "print", a: parseExpr() }; }
    if (peek("if")) {
      pos++;
      const nd = { kind: "if", a: parseExpr(), c: null };
      expect("then");
      nd.b = parseBlock("else", "end");
      if (peek("else")) { pos++; nd.c = parseBlock("end", "end"); }
      expect("end"); expect("if");
      return nd;
    }
    if (peek("while")) {
      pos++;
      const nd = { kind: "while", a: parseExpr() };
      nd.b = parseBlock("wend", "wend");
      expect("wend");
      return nd;
    }
    if (tk().kind === TK_VAR) {
      const nd = { kind: "let", val: tk().text.charCodeAt(0) - 97 };
      pos++; expect("=");
      nd.a = parseExpr();
      return nd;
    }
    fail("分からない文です: " + tk().text);
  }

  const prog = parseBlock("", "");
  if (tk().kind !== TK_EOF) fail("文の始まりではありません: " + tk().text);

  // ----- 機械語を書く -----
  const code = [];
  const emit = (...bs) => { for (const b of bs) code.push(b & 0xFF); };
  const emit4 = v => emit(v, v >> 8, v >> 16, v >> 24);
  const emit8 = v => { v = BigInt.asUintN(64, BigInt(v)); for (let k = 0n; k < 8n; k++) code.push(Number((v >> (k * 8n)) & 0xFFn)); };
  const patch4 = (at, v) => { code[at] = v & 0xFF; code[at + 1] = (v >> 8) & 0xFF; code[at + 2] = (v >> 16) & 0xFF; code[at + 3] = (v >> 24) & 0xFF; };
  const here = () => code.length;
  const emitJz = () => { emit(0x58, 0x48, 0x85, 0xC0, 0x0F, 0x84); const at = here(); emit4(0); return at; }; // pop rax / test rax,rax / jz
  const emitJmp = () => { emit(0xE9); const at = here(); emit4(0); return at; };
  const patchHere = at => patch4(at, here() - (at + 4));
  const SETCC = { "=": 0x94, "<>": 0x95, "<": 0x9C, ">": 0x9F, "<=": 0x9E, ">=": 0x9D };

  function genExpr(nd) {
    switch (nd.kind) {
      case "num": emit(0x48, 0xB8); emit8(nd.val); emit(0x50); break;             // mov rax, 数 / push rax
      case "var": emit(0x48, 0x8B, 0x83); emit4(nd.val * 8); emit(0x50); break;    // mov rax, [rbx+変数] / push rax
      case "neg": genExpr(nd.a); emit(0x58, 0x48, 0xF7, 0xD8, 0x50); break;        // pop rax / neg rax / push rax
      case "bin":
        genExpr(nd.a); genExpr(nd.b);
        emit(0x59, 0x58);                                                         // pop rcx / pop rax
        switch (nd.op) {
          case "+": emit(0x48, 0x01, 0xC8); break;                                // add rax, rcx
          case "-": emit(0x48, 0x29, 0xC8); break;                                // sub rax, rcx
          case "*": emit(0x48, 0x0F, 0xAF, 0xC1); break;                          // imul rax, rcx
          case "/": emit(0x48, 0x99, 0x48, 0xF7, 0xF9); break;                    // cqo / idiv rcx
          case "mod": emit(0x48, 0x99, 0x48, 0xF7, 0xF9, 0x48, 0x89, 0xD0); break; // cqo / idiv rcx / mov rax, rdx
          default:
            emit(0x48, 0x39, 0xC8);                                               // cmp rax, rcx
            emit(0x0F, SETCC[nd.op], 0xC0);                                       // setcc al
            emit(0x0F, 0xB6, 0xC0);                                               // movzx eax, al
            emit(0x48, 0xF7, 0xD8);                                               // neg rax（正しいとき -1）
        }
        emit(0x50);                                                               // push rax
    }
  }

  const callFix = [];
  function emitCallPrint() {
    emit(0x48, 0x83, 0xEC, 32, 0xE8);   // sub rsp, 32 / call Print
    callFix.push(here()); emit4(0);
    emit(0x48, 0x83, 0xC4, 32);         // add rsp, 32
  }

  function genBlock(list) {
    for (const nd of list) {
      switch (nd.kind) {
        case "let": genExpr(nd.a); emit(0x58, 0x48, 0x89, 0x83); emit4(nd.val * 8); break; // pop rax / mov [rbx+変数], rax
        case "print": genExpr(nd.a); emit(0x59); emitCallPrint(); break;                 // pop rcx
        case "if": {
          genExpr(nd.a);
          const j1 = emitJz();
          genBlock(nd.b);
          if (nd.c) { const j2 = emitJmp(); patchHere(j1); genBlock(nd.c); patchHere(j2); }
          else patchHere(j1);
          break;
        }
        case "while": {
          const top = here();
          genExpr(nd.a);
          const j1 = emitJz();
          genBlock(nd.b);
          const j2 = emitJmp();
          patch4(j2, top - (j2 + 4));
          patchHere(j1);
          break;
        }
      }
    }
  }

  // 本体
  emit(0x53);                                       // push rbx
  emit(0x48, 0x81, 0xEC); emit4(208);               // sub rsp, 208（変数 26 個）
  emit(0x48, 0x89, 0xE3);                           // mov rbx, rsp
  emit(0x31, 0xC0);                                 // xor eax, eax
  for (let v = 0; v < 26; v++) { emit(0x48, 0x89, 0x83); emit4(v * 8); }
  genBlock(prog);
  emit(0x31, 0xC0);                                 // xor eax, eax
  emit(0x48, 0x81, 0xC4); emit4(208);               // add rsp, 208
  emit(0x5B, 0xC3);                                 // pop rbx / ret

  // Print ルーチン（rcx の数を 10 進にして改行付きで書く）
  const printAt = here();
  emit(0x53, 0x56, 0x57);                           // push rbx / rsi / rdi
  emit(0x48, 0x83, 0xEC, 80);                       // sub rsp, 80
  emit(0x48, 0x89, 0xC8);                           // mov rax, rcx
  emit(0x48, 0x8D, 0x7C, 0x24, 71);                 // lea rdi, [rsp+71]
  emit(0xC6, 0x07, 10);                             // mov byte [rdi], 10
  emit(0x48, 0x89, 0xFE);                           // mov rsi, rdi
  emit(0x48, 0x89, 0xC3);                           // mov rbx, rax
  emit(0x48, 0x85, 0xC0);                           // test rax, rax
  emit(0x79, 3);                                    // jns +3
  emit(0x48, 0xF7, 0xD8);                           // neg rax
  emit(0xB9); emit4(10);                            // mov ecx, 10
  const loopTop = here();
  emit(0x31, 0xD2);                                 // xor edx, edx
  emit(0x48, 0xF7, 0xF1);                           // div rcx
  emit(0x80, 0xC2, 0x30);                           // add dl, '0'
  emit(0x48, 0xFF, 0xCE);                           // dec rsi
  emit(0x88, 0x16);                                 // mov [rsi], dl
  emit(0x48, 0x85, 0xC0);                           // test rax, rax
  emit(0x75); emit(loopTop - (here() + 1));         // jnz loopTop
  emit(0x48, 0x85, 0xDB);                           // test rbx, rbx
  emit(0x79, 6);                                    // jns +6
  emit(0x48, 0xFF, 0xCE);                           // dec rsi
  emit(0xC6, 0x06, 0x2D);                           // mov byte [rsi], '-'
  emit(0x48, 0xC7, 0xC1); emit4(-11);               // mov rcx, -11
  emit(0xFF, 0x15); const iatFix1 = here(); emit4(0); // call [GetStdHandle]
  emit(0x48, 0x89, 0xC1);                           // mov rcx, rax
  emit(0x48, 0x89, 0xF2);                           // mov rdx, rsi
  emit(0x4C, 0x8D, 0x47, 1);                        // lea r8, [rdi+1]
  emit(0x49, 0x29, 0xF0);                           // sub r8, rsi
  emit(0x4C, 0x8D, 0x4C, 0x24, 40);                 // lea r9, [rsp+40]
  emit(0x48, 0xC7, 0x44, 0x24, 32); emit4(0);       // mov qword [rsp+32], 0
  emit(0xFF, 0x15); const iatFix2 = here(); emit4(0); // call [WriteFile]
  emit(0x48, 0x83, 0xC4, 80);                       // add rsp, 80
  emit(0x5F, 0x5E, 0x5B, 0xC3);                     // pop rdi / rsi / rbx / ret
  for (const at of callFix) patch4(at, printAt - (at + 4));

  // インポート（kernel32.dll の GetStdHandle と WriteFile）
  const SECT_RVA = 0x1000;
  const align = n => { while (here() % n) emit(0); };
  const emitString = s => { for (const ch of s) emit(ch.charCodeAt(0)); emit(0); };
  align(8);
  const impDir = here(); for (let k = 0; k < 10; k++) emit4(0);
  const ilt = here(); emit8(0); emit8(0); emit8(0);
  const iat = here(); emit8(0); emit8(0); emit8(0);
  const dllName = here(); emitString("kernel32.dll");
  align(2); const hint1 = here(); emit(0, 0); emitString("GetStdHandle");
  align(2); const hint2 = here(); emit(0, 0); emitString("WriteFile");
  patch4(impDir, SECT_RVA + ilt);
  patch4(impDir + 12, SECT_RVA + dllName);
  patch4(impDir + 16, SECT_RVA + iat);
  patch4(ilt, SECT_RVA + hint1); patch4(ilt + 8, SECT_RVA + hint2);
  patch4(iat, SECT_RVA + hint1); patch4(iat + 8, SECT_RVA + hint2);
  patch4(iatFix1, iat - (iatFix1 + 4));
  patch4(iatFix2, iat + 8 - (iatFix2 + 4));

  // ----- PE ファイル -----
  const cp = code.length;
  const roundUp = (v, u) => Math.ceil(v / u) * u;
  const rawSize = roundUp(cp, 0x200);
  const img = new Uint8Array(0x200 + rawSize);
  const dv = new DataView(img.buffer);
  const W2 = (at, v) => dv.setUint16(at, v, true);
  const W4 = (at, v) => dv.setUint32(at, v >>> 0, true);
  img[0] = 0x4D; img[1] = 0x5A;                     // "MZ"
  W4(0x3C, 0x40);
  const pe = 0x40;
  img[pe] = 0x50; img[pe + 1] = 0x45;               // "PE"
  W2(pe + 4, 0x8664);                               // x64
  W2(pe + 6, 1);                                    // セクションの数
  W2(pe + 20, 240);                                 // オプション ヘッダーの大きさ
  W2(pe + 22, 0x22);                                // 実行できるファイル
  const opt = pe + 24;
  W2(opt, 0x20B);                                   // PE32+
  W4(opt + 4, rawSize);
  W4(opt + 16, SECT_RVA);                           // 実行を始める場所
  W4(opt + 20, SECT_RVA);
  W4(opt + 24, 0); W4(opt + 28, 1);                 // ImageBase
  W4(opt + 32, 0x1000);
  W4(opt + 36, 0x200);
  W2(opt + 40, 6);
  W2(opt + 48, 6);
  W4(opt + 56, SECT_RVA + roundUp(cp, 0x1000));
  W4(opt + 60, 0x200);
  W2(opt + 68, 3);                                  // コンソール
  W2(opt + 70, 0x8100);
  W4(opt + 72, 0x100000); W4(opt + 80, 0x1000);     // スタック
  W4(opt + 88, 0x100000); W4(opt + 96, 0x1000);     // ヒープ
  W4(opt + 108, 16);
  W4(opt + 112 + 8, SECT_RVA + impDir); W4(opt + 112 + 12, 40);  // インポート
  W4(opt + 112 + 96, SECT_RVA + iat); W4(opt + 112 + 100, 24);   // IAT
  const sec = opt + 240;
  img.set([0x2E, 0x74, 0x65, 0x78, 0x74], sec);     // ".text"
  W4(sec + 8, cp);
  W4(sec + 12, SECT_RVA);
  W4(sec + 16, rawSize);
  W4(sec + 20, 0x200);
  W4(sec + 36, 0xE0000060);
  img.set(code, 0x200);
  return { bytes: img, codeSize: cp };
}
