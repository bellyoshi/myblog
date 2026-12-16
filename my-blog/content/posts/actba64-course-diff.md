---
title: "「ActBa64 は ここを改善したよ発表会」を公開しました（全17回）"
date: 2026-12-10T23:15:00+09:00
draft: false
description: "ActiveBasic のプログラムを今のパソコンで動かすために ActBa64 で変えたところを、ActiveBasic 4.24 と並べて見せる発表会（全17回）を公開した。64 ビット、UTF-8、DirectX 11、Linux、直した不具合など。"
tags: ["Actba64", "ActiveBasic", "講座", "ActiveBasic 4.24", "互換性", "発表会"]
categories: ["技術"]
author: "ブログ管理者"
---

# 「ActBa64 は ここを改善したよ発表会」を公開しました（全17回）

[ActBa64 は ここを改善したよ発表会](/diff/) を公開しました。

ActBa64 は、ActiveBasic のプログラムがそのまま動くように作った、64 ビットの BASIC コンパイラーです。この講座は、その ActiveBasic のプログラムを今のパソコンで動かすために、ActBa64 で変えたところを 1 つずつ見せる発表会です。

発表者は、この講座だけ蝶ネクタイをしているバクスビー。最前列で聞くあくとばちゃんが、気になったことをすぐ手を挙げて質問します。

## 作るもの・学ぶこと

どの回も、ActiveBasic 4.24 で本当にビルドして出たエラーや結果（茶色の枠）と、ActBa64 で動かした結果（黒い枠）を並べています。#console がいらなくなった、64 ビットの exe、文字は UTF-8、Virtual と Override、DirectX 9 から 11 へ、Linux でも動く、など全部で 17 個の発表です。最後は 20 年前の入門講座を動かします。

## 目次

**書きやすくなった**

1. [#console がいらなくなった](/diff/step01/)
2. [MsgBox "HelloWorld" が通る](/diff/step02/)
3. [コマンドラインでコンパイルできる](/diff/step03/)

**今のパソコンに合わせた**

4. [64 ビットの exe](/diff/step04/)
5. [文字は UTF-8](/diff/step05/)
6. [大きな数が、ちゃんと出る](/diff/step06/)

**書ける文が増えた**

7. [Virtual と Override](/diff/step07/)
8. [cdecl の関数を自分で書ける](/diff/step08/)

**不具合を直した・小さな工夫**

9. [#include で固まらない](/diff/step09/)
10. [小さなやさしさ](/diff/step10/)
11. [関数の中の大きな配列で落ちない](/diff/step11/)

**広がった**

12. [DirectX 9 から DirectX 11 へ](/diff/step12/)
13. [Linux でも動く](/diff/step13/)
14. [もっと昔のプログラムも](/diff/step14/)
15. [デバッガー](/diff/step15/)

**おわりに**

16. [まだ同じところ・まだ足りないところ](/diff/step16/)
17. [20 年前の入門講座を動かす](/diff/step17/)

## 読む前に

[基本講座](/basic/)を終えていれば読めます（発表 12 は DirectX 講座、発表 7・8 は少し上級）。ActiveBasic を使っていた人は、基本講座より先にこちらを読んでもかまいません。

ActBa64 の結果は、ActBa64 Ver0.2.9 でコンパイルして動かした出力を、そのまま載せています。

## この講座のあと

ActiveBasic を使っていた人は、そのまま [DirectX 講座](/directx/)や [Win32 講座](/win32/)に進んでも大丈夫です。

講座はこちら → **[ActBa64 は ここを改善したよ発表会](/diff/)**
