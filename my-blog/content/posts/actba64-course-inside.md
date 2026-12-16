---
title: "「ActBa64 のしくみ講座」を公開しました（全20回）"
date: 2026-12-11T15:16:00+09:00
draft: false
description: "約 5 万行の ActiveBasic のソースでできた actba64.exe の中を、前処理・字句解析・構文解析・中間表現（IR）・機械語・PE まで 1 段ずつたどる講座（全20回）を公開した。"
tags: ["Actba64", "ActiveBasic", "講座", "コンパイラ", "IR", "x64", "PE", "セルフホスト"]
categories: ["技術"]
author: "ブログ管理者"
---

# 「ActBa64 のしくみ講座」を公開しました（全20回）

[ActBa64 のしくみ講座](/inside/) を公開しました。

ActBa64 のコンパイラー actba64.exe は、211 個のファイル、5 万 1760 行の ActiveBasic のソースでできていて、ActBa64 自身でコンパイルされています。この講座では、そのソースを読みながら、ソースが前処理・字句解析・構文解析・中間表現（IR）・機械語を通って exe になるまでを、1 段ずつたどります。

中の様子は、トークン・構文木・IR・機械語を表示するように少しだけ書き足した「観察用の actba64」で、実際に見ていきます。

## 作るもの・学ぶこと

ActBa64 の地図と自分で自分をコンパイルするところから始めて、入口、前処理、字句解析、構文解析と定数の畳み込み、AST、型の表、AstToIr、スタック マシンの IR、変数とフレーム、Win64 の呼び出し規約、文字列と GC、クラスと vtable、x64 の機械語、インポートと PE、32 ビットと Linux までを歩きます。

## 目次

**はじめに**

1. [ActBa64 の地図](/inside/step01/)
2. [自分で自分をコンパイルする](/inside/step02/)

**前処理と構文解析編**

3. [入口 ― コマンドラインから CompileInput まで](/inside/step03/)
4. [前処理 ― 1 本のソースにまとめる](/inside/step04/)
5. [字句解析 ― 文字をトークンに](/inside/step05/)
6. [構文解析 ― 文を読む](/inside/step06/)
7. [式の構文解析と定数の畳み込み](/inside/step07/)
8. [構文木（AST）を見る](/inside/step08/)
9. [型の表 ― Type と Class](/inside/step09/)

**中間表現編**

10. [下ろす ― AstToIr の全体](/inside/step10/)
11. [中間表現（IR）とスタック マシン](/inside/step11/)
12. [変数とフレーム](/inside/step12/)
13. [If とループ](/inside/step13/)
14. [関数の呼び出しと Win64 の約束](/inside/step14/)
15. [文字列と GC](/inside/step15/)
16. [クラスと vtable](/inside/step16/)

**機械語編**

17. [IR から x64 の機械語へ](/inside/step17/)
18. [exe を書く ― インポートと PE](/inside/step18/)
19. [32 ビットと Linux](/inside/step19/)

**おわりに**

20. [まとめ ― 5 万行の歩き方](/inside/step20/)

## 読む前に

[コンパイラ講座](/compiler/)、[パート2](/compiler2/)、[セルフホスト講座](/selfhost/)を読んでいると分かりやすいですが、必要なことはもう一度説明しています。

配布されている actba64.exe は、このソースをコンパイルしたものとバイト単位で同じでした（Vol2）。

## この講座のあと

講座で作った 5 つのコンパイラーのちがいは、[比較表](/posts/actba64-compiler-comparison/)にまとめています。

講座はこちら → **[ActBa64 のしくみ講座](/inside/)**
