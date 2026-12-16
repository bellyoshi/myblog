---
title: "「ActBa64 ProjectEditor の裏側講座」を公開しました（全14回）"
date: 2026-12-13T07:47:00+09:00
draft: false
description: "ActBa64 の ProjectEditor のソースをのぞきながら、同じしくみの小さなエディター「AEdit」を育てる講座（全14回）を公開した。文字の描画、キャレット、日本語入力、色付け、行番号、補完、actba64.exe でのコンパイルまで。"
tags: ["Actba64", "ActiveBasic", "講座", "ProjectEditor", "エディター", "Win32"]
categories: ["技術"]
author: "ブログ管理者"
---

# 「ActBa64 ProjectEditor の裏側講座」を公開しました（全14回）

[ActBa64 ProjectEditor の裏側講座](/editor/) を公開しました。

ActBa64 のエディター ProjectEditor は、文字を描くのも、キャレットを動かすのも、色を付けるのも、全部自分でやっています。この講座では、ProjectEditor のソースをのぞきながら、同じしくみの小さなエディター「AEdit」を 1 回ずつ育てます。

Win32 講座でテキスト エディター「Memo」を作ったあくとばちゃんが、「エディット コントロールじゃ、キーワードだけ青くできない」と言い出したところから始まります。

## 作るもの・学ぶこと

文字を自分で描き、キャレットと文字の入力、日本語入力、選択・コピー・元に戻す、キーワード・文字列・コメントの色、行番号、自動インデント、検索と置換、補完と進み、最後は actba64.exe を呼んでコンパイルし、エラーの行へ飛べるエディターになります。AEdit は aedit.abp 1 つのソースで、最後は 1,800 行くらいです。毎回の「裏側」では、同じ機能を ProjectEditor がどう作っているかを本物のソースで見ます。

## 目次

**はじめに**

1. [ProjectEditor の中をのぞく](/editor/step01/)

**文字を描く編**

2. [文字を自分で描く](/editor/step02/)
3. [キャレットと文字の入力](/editor/step03/)
4. [日本語を打つ](/editor/step04/)
5. [選ぶ・コピー・元に戻す](/editor/step05/)

**色と形編**

6. [キーワードに色を付ける](/editor/step06/)
7. [文字列とコメントの色](/editor/step07/)
8. [行番号](/editor/step08/)
9. [自動インデント](/editor/step09/)

**便利な機能編**

10. [検索と置換](/editor/step10/)
11. [補完](/editor/step11/)

**コンパイル編**

12. [actba64.exe を呼ぶ](/editor/step12/)
13. [エラーの行へ飛ぶ](/editor/step13/)
14. [まとめ](/editor/step14/)

## 読む前に

[Win32 講座](/win32/)の Vol12「テキスト エディターを作る」の続きです。窓やメッセージの基本は、Win32 講座で学べます。

各回のサンプルは ActBa64 Ver0.2.9 でコンパイルして動かし、画面はそのまま撮ったものです。

## この講座のあと

作ったエディターで、[コンパイラ講座](/compiler/)のミニBASIC を書いてみるのもおすすめです。

講座はこちら → **[ActBa64 ProjectEditor の裏側講座](/editor/)**
