---
title: "「ActBa64 コンパイラ講座 パート2 ミニPascal を作る」を公開しました（全25回）"
date: 2026-12-11T15:14:00+09:00
draft: false
description: "ActBa64 で、型・手続き・配列・レコードのある「ミニPascal」のコンパイラーを作る講座（全25回）を公開した。字句解析、再帰下降、記号表と型検査、アセンブラー、コード生成、静的リンク、x64 の exe まで。"
tags: ["Actba64", "ActiveBasic", "講座", "コンパイラ", "コンパイラ講座", "Pascal", "PE"]
categories: ["技術"]
author: "ブログ管理者"
---

# 「ActBa64 コンパイラ講座 パート2 ミニPascal を作る」を公開しました（全25回）

[ActBa64 コンパイラ講座 パート2 ミニPascal を作る](/compiler2/) を公開しました。

- **難易度:** ★★★★★（とてもむずかしい）
- **学習時間の目安:** 約 20 時間（1 回 約 50 分。サンプルをコピーして動かしながら読んだときの目安です。）




ActBa64 で、Pascal の基本の文法をひととおり持つ小さな言語「ミニPascal」のコンパイラーを作る講座です。コンパイラ講座（パート1）でミニBASIC のコンパイラーを作りきったあくとばちゃんが、バクスビーといっしょに、型・手続き・配列・レコードのある言語に挑みます。

## 作るもの・学ぶこと

ミニPascal は、整数（64 ビット）・boolean・char と、配列・レコードを持ち、if・while・repeat・for・case、引数とローカル変数のある手続き・関数（再帰・var 引数・入れ子）、write・writeln・read・readln が使える言語です。作ったコンパイラーは、コンソールで動く x64 の exe を書き出します。最後は 8 クイーンなどをミニPascal で書いて動かします。

## 目次

**はじめに**

1. [Pascal ってどんな言語？](/compiler2/step01/)
2. [ミニPascal の文法](/compiler2/step02/)

**字句解析編**

3. [字句解析器を作る](/compiler2/step03/)
4. [記号・文字列・コメント](/compiler2/step04/)

**構文解析編**

5. [再帰下降で読む ― プログラムと宣言](/compiler2/step05/)
6. [式と演算子の優先順位](/compiler2/step06/)
7. [文を読む](/compiler2/step07/)
8. [手続きと関数を読む](/compiler2/step08/)

**意味解析編**

9. [記号表とスコープ](/compiler2/step09/)
10. [型と型検査](/compiler2/step10/)
11. [配列とレコードの型](/compiler2/step11/)

**機械語の土台編**

12. [小さなアセンブラー](/compiler2/step12/)
13. [exe の骨組み](/compiler2/step13/)
14. [write と writeln](/compiler2/step14/)

**コード生成編**

15. [式と代入](/compiler2/step15/)
16. [if・while・repeat](/compiler2/step16/)
17. [for と case](/compiler2/step17/)
18. [手続きと関数を呼ぶ](/compiler2/step18/)
19. [var 引数](/compiler2/step19/)
20. [入れ子の手続きと静的リンク](/compiler2/step20/)
21. [配列と範囲チェック](/compiler2/step21/)
22. [レコード](/compiler2/step22/)
23. [read と readln](/compiler2/step23/)

**完成編**

24. [ミニPascal で書いてみる](/compiler2/step24/)
25. [まとめ](/compiler2/step25/)

## 読む前に

[コンパイラ講座](/compiler/)（パート1）を読んでいると分かりやすいです。パート1 より回数を増やして、1 つずつくわしく見ていきます。

サンプルは ActiveBasic 4.20 でもコンパイルできるように書いてあります。

## この講座のあと

次は、ActBa64 の前身が自分自身をコンパイルするまでを読む [セルフホスト講座](/selfhost/)へ。

講座はこちら → **[ActBa64 コンパイラ講座 パート2 ミニPascal を作る](/compiler2/)**
