---
title: "ブラウザだけで exe を作る ― ミニBASIC コンパイラー mbc を JavaScript に移してみた"
date: 2026-12-18T07:00:00+09:00
draft: false
description: "コンパイラ講座パート1で作ったミニBASIC コンパイラー mbc を JavaScript に移した。テキストエリアに書いたプログラムを、サーバーも WebAssembly も使わずにブラウザの中で x64 の Windows exe にし、Blob でダウンロードする。"
tags: ["Actba64", "ActiveBasic", "コンパイラ", "コンパイラ講座", "JavaScript", "PE", "x64"]
categories: ["技術"]
author: "ブログ管理者"
---

# ブラウザだけで exe を作る

[ActBa64 コンパイラ講座](/compiler/)（パート1）で作ったミニBASIC のコンパイラー **mbc** を、JavaScript に移してみました。

**[mbc HTML 版を開く](/compiler/web/)**

テキストエリアにミニBASIC を書いて「exe を保存」を押すと、x64 の Windows コンソール用 exe がダウンロードされます。サーバーには何も送りません。コンパイルはブラウザの中だけで済んでいます。

```basic
' フィボナッチ数を 15 個
a = 0
b = 1
i = 0
While i < 15
  Print a
  t = a + b
  a = b
  b = t
  i = i + 1
Wend
```

これを保存してできた `fib.exe` をコマンドプロンプトで動かすと、`0 1 1 2 3 5 … 377` が 1 行ずつ出ます。ファイルは 1,536 バイトです。

## よくあるものと、どこがちがうか

ブラウザでプログラムを動かすものはたくさんあります。

- JavaScript で書いた BASIC のインタープリター … その場で動かすだけで、exe は作りません。
- オンラインのコンパイラー … コンパイルしているのはサーバーです。
- Clang などを WebAssembly にしたもの … ブラウザでコンパイルできますが、数十 MB のツールをまるごと持ってきます。

今回のものは、言語の読み取りから x64 の機械語、インポート表、PE ヘッダーまで、全部自分で書いた JavaScript **約 300 行**です。中身を最後まで読める大きさにしてあります。

## ファイルは 3 つ

| ファイル | 中身 |
|---|---|
| [index.html](/compiler/web/) | 画面。テキストエリア、保存ボタン、できた exe の 16 進表示 |
| [compiler.js](/compiler/web/compiler.js) | コンパイラー。`compile(src)` が exe のバイト列を返す |
| [samples.js](/compiler/web/samples.js) | サンプル 3 つ（fib・collatz・perfect）と、サンプル ボタンの動き |

## mbc.abp との対応

compiler.js は、講座の [Vol14](/compiler/step14/) の `mbc.abp` を 1 行ずつ移したものです。並べると同じ形をしています。

| mbc.abp（ActBa64） | compiler.js（JavaScript） |
|---|---|
| `Tokenize` と `tkKind[]`・`tkText[]` の配列 | 字句解析。トークンは `{ kind, text, line }` のオブジェクト |
| `ParseExpr`〜`ParseStatement`、`ndKind[]` などの配列でできた構文木 | 同じ名前の関数。構文木は `{ kind: "bin", op, a, b }` のオブジェクト |
| `Emit1`・`Emit4`・`Emit8`・`Patch4` | `emit`・`emit4`・`emit8`・`patch4`。`code` は配列 |
| `GenExpr`・`GenBlock`・`GenProgram` | `genExpr`・`genBlock` と本体の出力 |
| `GenPrintRoutine`（数を 10 進にして WriteFile） | 同じ機械語をそのまま |
| `GenImports`（kernel32.dll の GetStdHandle・WriteFile） | 同じ |
| `WriteExe`（PE ヘッダーを書いて CreateFile） | `DataView` でヘッダーを書いて `Uint8Array` を返す |

ちがうのは次の 3 つくらいです。

1. **配列の代わりにオブジェクト**。ActBa64 では構文木をいくつかの配列で表しましたが、JavaScript ではオブジェクトをそのまま使いました。
2. **64 ビットの数は BigInt**。JavaScript の普通の数は 53 ビットまでしか正確に持てないので、`mov rax, 数` の 8 バイトは `BigInt` で書き出しています。
3. **ファイルに書く代わりに Blob**。ブラウザはファイルに直接書けないので、最後の一歩だけ変えています。

```js
const blob = new Blob([result.bytes], { type: "application/octet-stream" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = name;
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(url), 1000);
```

`Uint8Array` を Blob にして、一時的な `<a download>` をクリックさせるだけです。

## 同じ exe ができるか

3 つのサンプルで試しました。

| サンプル | コードとデータ | ファイル | 実行結果 |
|---|---|---|---|
| fib | 682 バイト | 1,536 バイト | 0 1 1 2 3 5 … 377 |
| collatz | 850 バイト | 1,536 バイト | 111、9232 |
| perfect | 954 バイト | 1,536 バイト | 6、28、496、8128 |

機械語の並べ方も PE の作り方も mbc.abp と同じなので、同じソースからは同じ形の exe ができます。

## 使うときの注意

- ダウンロードした exe には署名がありません。ブラウザや Windows の SmartScreen が警告を出すことがあります。
- 言語は講座パート1のミニBASIC そのままです。変数は a〜z の 26 個、64 ビット整数だけ、文は `Print`・代入・`If 〜 Else 〜 End If`・`While 〜 Wend` です。
- 書き間違えると「エラー（3 行目）: 式がありません」のように、何行目かが出ます。

## おわりに

講座で作ったコンパイラーは「ActBa64 で書いた、ActBa64 の外で動く exe を作るもの」でした。今回は言語を JavaScript に変えただけで、やっていることは同じです。コンパイラーは、バイトの並びを決まった形で書き出すプログラムにすぎません。どの言語で書いても、どこで動かしても同じ exe ができます。

しくみを 1 段ずつ知りたい方は、[コンパイラ講座 パート1](/compiler/) の Vol1 からどうぞ。トークンに分けるところは [Vol3](/compiler/step03/)、PE ファイルは [Vol12](/compiler/step12/)、exe にするところは [Vol13](/compiler/step13/) です。
