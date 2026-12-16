---
title: "「ActiveBasic セルフホスト講座」を公開しました（全16回）"
date: 2026-12-11T15:15:00+09:00
draft: false
description: "ActBa64 が生まれる前、ActiveBasic 4.20 で書いた 32 ビットのコンパイラー・アセンブラー・リンカーが 5 日目に自分自身をコンパイルできるようになるまでを、ソースを読んでたどる講座（全16回）を公開した。"
tags: ["Actba64", "ActiveBasic", "講座", "セルフホスト", "コンパイラ", "リンカ", "アセンブラ", "x86"]
categories: ["技術"]
author: "ブログ管理者"
---

# 「ActiveBasic セルフホスト講座」を公開しました（全16回）

[ActiveBasic セルフホスト講座](/selfhost/) を公開しました。

- **難易度:** ★★★★★（とてもむずかしい）
- **学習時間の目安:** 約 2.5 時間（1 回 約 10 分。サンプルは動かさず、読んで見るだけのときの目安です。）




ActBa64 が生まれる前、作者は ActiveBasic 4.20 で、ActiveBasic を 32 ビットの機械語にするコンパイラー・アセンブラー・リンカーを作りました。そして作り始めてから 5 日目に、そのコンパイラーで自分自身をコンパイルできるようになりました（セルフホスト）。

この講座では、Actba64-prototype リポジトリに残っている 32 ビット版のソースを読みながら、その道のりをたどります。「コンパイラーが自分をコンパイルする」と聞いて目を丸くしているあくとばちゃんに、ActBa64 の生い立ちをよく知るバクスビーが話します。

## 作るもの・学ぶこと

リンカー ablinker、アセンブラー abassembler、コンパイラー abc、ビルドの司令塔 abpc の 4 つの道具を 1 つずつ読み、Phase 0〜10 で自分をコンパイルできるまでを追い、最後は stage0 → stage1 → stage2 と、本当にセルフホストを再現します。

## 目次

**はじめに**

1. [セルフホストってなに？](/selfhost/step01/)
2. [1 週間の記録](/selfhost/step02/)

**道具編**

3. [4 つの道具](/selfhost/step03/)
4. [32 ビットの機械語と呼び出しの約束](/selfhost/step04/)
5. [ablinker ― COFF から exe へ](/selfhost/step05/)
6. [abassembler ― 1 行ずつ機械語に](/selfhost/step06/)
7. [abassembler ― ラベルと COFF](/selfhost/step07/)
8. [abc ― 1 行ずつコンパイルする](/selfhost/step08/)
9. [abc ― 式を機械語に](/selfhost/step09/)
10. [abc ― Sub と Function](/selfhost/step10/)
11. [abc ― 文字列と実行時ライブラリー](/selfhost/step11/)
12. [abpc ― プロジェクトを 1 つにまとめる](/selfhost/step12/)

**セルフホスト編**

13. [Phase 0〜10 ― 自分をコンパイルできるまで](/selfhost/step13/)
14. [2 つのコンパイラーで動くコードを書く](/selfhost/step14/)
15. [stage0 → stage1 → stage2](/selfhost/step15/)

**おわりに**

16. [そして 64 ビットへ](/selfhost/step16/)

## 読む前に

[コンパイラ講座](/compiler/)（パート1）か [パート2](/compiler2/) を読んでいると分かりやすいですが、必要なことはもう一度説明しています。

「実行したところ」は、このソースから実際に作った 32 ビットのツール（stage2）を動かした出力です。

## この講座のあと

次は、今の actba64.exe の中を歩く [しくみ講座](/inside/)へ。

講座はこちら → **[ActiveBasic セルフホスト講座](/selfhost/)**
