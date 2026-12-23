---
title: "ActBa64 に -js を足す ― x64 の命令を JavaScript の文にする"
date: 2026-12-20T21:30:00+09:00
draft: false
description: "ActBa64 に、JavaScript を出力するオプション -js を足した。中間表現の命令を 1 つずつ JavaScript の文にし、64 ビットのレジスターは 32 ビットの組で持つ。できた actba64.js を Node.js で動かすと、ActBa64 自身をビルドでき、ネイティブ版と同じ exe になった。"
tags: ["Actba64", "ActiveBasic", "コンパイラ", "JavaScript", "セルフホスト", "x64", "PE"]
categories: ["技術"]
author: "ブログ管理者"
---

# ActBa64 に -js を足す

[一周の計画](/posts/actba64-loop-plan/)の、1 つめの壁です。ブラウザーで ActBa64 を動かすには、JavaScript 版の ActBa64 が要ります。手で移すかわりに、**ActBa64 に JavaScript を出させる**ことにしました。

```
actba64 actba64.pj -js -o actba64.js
```

これで、ActBa64 自身が 12 MB・約 45 万行の JavaScript になります。

## どこで JavaScript にするか

ActBa64 はソースを次の順に変えていきます。

```
ソース → 構文木 → 中間表現（IR） → 機械語 → PE（exe）
```

IR は、x64 の命令に近い形の命令の並びです。種類は約 170 あります。-js では、この IR の命令を 1 つずつ JavaScript の文にします。構文木から JavaScript を作るより、ずっと少ない手間で済みます。ActBa64 の文法をすべて知っているのは構文木の段で、IR まで来れば「レジスターとメモリーを読み書きする命令」しか残っていないからです。

## レジスターとメモリー

JavaScript の数は 64 ビットの浮動小数点なので、64 ビットの整数をそのまま持てません。そこで、レジスターを **32 ビットの組**で持ちます。

```js
var ax = 0, ah = 0, cx = 0, ch = 0, dx = 0, dh = 0;   // rax の下位・上位、rcx …
var sp = 0, bp = 0;                                    // rsp・rbp
var zf = false, lt = false, ltu = false;               // 比べた結果
```

x64 と同じく、eax に書いたら上位（ah）は 0 にします。足し算や掛け算は、組のまま計算する小さな関数（`add64`・`mul64` など）を呼びます。

メモリーは 1 つの ArrayBuffer です。アドレスは exe の中の位置（RVA）と同じにしてあり、大域変数・文字列・ヒープ・スタックがその中に並びます。`I32`（Int32Array）と `U8`（Uint8Array）で読み書きします。

## 手続きは switch の関数に

ActBa64 は `GoTo` や `GoSub` も使えるので、飛び先がたくさんあります。そこで、手続きを 1 つの JavaScript の関数にし、ラベルを `switch` の `case` にしました。実際の出力の一部です。

```js
function F3(L){var t;for(;;){switch(L){case -1:
case 107:sp-=8;I32[sp>>2]=bp;I32[(sp>>2)+1]=0;bp=sp;sp-=8256;if(sp<SPLIM)stkovf();
I32[(bp-8)>>2]=cx;I32[(bp-4)>>2]=ch;
...
sp-=8;F33(731);
...
case 1347:sp=bp;bp=I32[sp>>2];sp+=16;return;
default:bad('label '+L);}}}
```

- 同じ関数の中へ飛ぶ: `{L=ラベル;continue;}`
- ほかの手続きを呼ぶ: `sp-=8;F33(731);`（戻り先の分だけスタックを下げてから呼ぶ）
- 関数のポインター: 実在しないアドレスを割り当て、表（`CT`）から関数を引く

Windows の API は、名前で引く表を実行時ライブラリー（actba64_jsrt.js）に用意しました。ファイルの読み書き、ヒープ、文字コードの変換など、ActBa64 自身が使うものはそろえてあります。

## 確かめたこと

**自分自身をビルドできるか。** Node.js で actba64.js を動かして ActBa64 をビルドすると、ネイティブの ActBa64 が作った exe と**バイト単位で同じ**になりました。かかる時間は、ネイティブの約 3 秒に対して約 38 秒です。

**JavaScript 版も変わらないか。** actba64.js で actba64.js を作り直すと、元の actba64.js とバイト単位で同じになりました。

**テストを全部通すと。** ActBa64 のテストのうち、コンソールで動く 588 本を、ネイティブと -js の両方でビルドして、出力と終了コードを比べました。

| 結果 | 本数 |
|---|---:|
| 同じ | 528 |
| ちがう | 60 |

ちがう 60 本は、どれも実行時ライブラリーにまだない API（`wsprintfA`・`InitializeCriticalSection`・画面を出す API など）を呼んでいるものです。それ以外のちがいは見つかっていません。

## 次は速さ

これで、JavaScript で ActBa64 を動かせるようになりました。ふつうのブラウザーで動かすページも作りました。

- **[ActBa64 JavaScript 版（actba64.js）が動くページ](/actba64/web/)**

ActiveBasic のプログラムを書いてボタンを押すと、ページの中の actba64.js がコンパイルして exe を保存します。ファイルの読み書きは、ページの中のメモリーに置いた「ファイルの代わり」が受け持ちます。できる exe は、ネイティブの ActBa64 が作るものとバイト単位で同じです。

もう 1 つの壁は、自作ブラウザーの JavaScript エンジン（JsRun）が、この 12 MB の actba64.js を現実的な時間で動かせるかです。次の記事からは、その速さの話を書きます。
