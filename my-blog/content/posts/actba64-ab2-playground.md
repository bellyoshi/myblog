---
title: "ActiveBasic 2.62 のプログラムをブラウザーで動かす ― AB2 プレイグラウンド"
date: 2026-12-31T16:05:00+09:00
draft: false
description: "昔の ActiveBasic 2.62（AB2）の書き方のプログラムを、ブラウザーの中でその場で動かせるようにした。Data と Restore を使ったクイズで遊びながら、今の書き方とちがうところと、まだ動かないものを紹介する。"
tags: ["Actba64", "ActiveBasic", "オンライン版", "ブラウザ", "BASIC"]
categories: ["技術"]
author: "ブログ管理者"
---

# AB2 のプログラムがブラウザーで動く

ActiveBasic 2.62（AB2）は、ActiveBasic の昔の版です。その書き方のプログラムを、ブラウザーの中で動かせるようにしました。

**[AB2 プレイグラウンドを開く](/actba64/playground-n88/#7-ab2)**

ダウンロードもインストールも要りません。ページは [N88-BASIC プレイグラウンド](/posts/actba64-n88-playground/)と同じものです。上の欄が「ActiveBasic 2.62」になっていれば、AB2 として動きます。

## クイズで遊ぶ

3 問のクイズを用意しました。**[クイズを開く](/actba64/playground-n88/#code=%23console%0ADim%20Q%24%20As%20String%2C%20A%24%20As%20String%2C%20K%24%20As%20String%0ADim%20I%20As%20Long%2C%20Ten%20As%20Long%0A%0AFor%20I%3D1%20To%203%0A%20%20%20%20Read%20Q%24%2C%20A%24%0A%20%20%20%20Print%20%22%E7%AC%AC%22%3B%20I%3B%20%22%E5%95%8F%20%22%3B%20Q%24%0A%20%20%20%20Input%20%22%E7%AD%94%E3%81%88%22%3B%20K%24%0A%20%20%20%20If%20K%24%3DA%24%20Then%0A%20%20%20%20%20%20%20%20Print%20%22%E6%AD%A3%E8%A7%A3%21%22%0A%20%20%20%20%20%20%20%20Ten%3DTen%2B1%0A%20%20%20%20Else%0A%20%20%20%20%20%20%20%20Print%20%22%E3%81%96%E3%82%93%E3%81%AD%E3%82%93%E3%80%82%E7%AD%94%E3%81%88%E3%81%AF%20%22%3B%20A%24%0A%20%20%20%20End%20If%0ANext%0APrint%20Ten%3B%20%22%E5%95%8F%20%E6%AD%A3%E8%A7%A3%E3%81%A7%E3%81%97%E3%81%9F%22%0A%0AData%20%E6%97%A5%E6%9C%AC%E3%81%A7%E3%81%84%E3%81%A1%E3%81%B0%E3%82%93%E9%AB%98%E3%81%84%E5%B1%B1%E3%81%AF%2C%20%E5%AF%8C%E5%A3%AB%E5%B1%B1%0AData%201%E5%B9%B4%E3%81%AF%E4%BD%95%E3%81%8B%E6%9C%88%2C%2012%0AData%20%E3%82%AB%E3%82%A8%E3%83%AB%E3%81%AE%E5%AD%90%E3%81%AF%2C%20%E3%82%AA%E3%82%BF%E3%83%9E%E3%82%B8%E3%83%A3%E3%82%AF%E3%82%B7&mode=ab2)**

1. リンクを開いて「実行」を押す
2. 右の黒い画面に問題が出るので、答えを打って Enter を押す

[![クイズを動かしたところ](/images/n88/quiz.webp)](/actba64/playground-n88/#code=%23console%0ADim%20Q%24%20As%20String%2C%20A%24%20As%20String%2C%20K%24%20As%20String%0ADim%20I%20As%20Long%2C%20Ten%20As%20Long%0A%0AFor%20I%3D1%20To%203%0A%20%20%20%20Read%20Q%24%2C%20A%24%0A%20%20%20%20Print%20%22%E7%AC%AC%22%3B%20I%3B%20%22%E5%95%8F%20%22%3B%20Q%24%0A%20%20%20%20Input%20%22%E7%AD%94%E3%81%88%22%3B%20K%24%0A%20%20%20%20If%20K%24%3DA%24%20Then%0A%20%20%20%20%20%20%20%20Print%20%22%E6%AD%A3%E8%A7%A3%21%22%0A%20%20%20%20%20%20%20%20Ten%3DTen%2B1%0A%20%20%20%20Else%0A%20%20%20%20%20%20%20%20Print%20%22%E3%81%96%E3%82%93%E3%81%AD%E3%82%93%E3%80%82%E7%AD%94%E3%81%88%E3%81%AF%20%22%3B%20A%24%0A%20%20%20%20End%20If%0ANext%0APrint%20Ten%3B%20%22%E5%95%8F%20%E6%AD%A3%E8%A7%A3%E3%81%A7%E3%81%97%E3%81%9F%22%0A%0AData%20%E6%97%A5%E6%9C%AC%E3%81%A7%E3%81%84%E3%81%A1%E3%81%B0%E3%82%93%E9%AB%98%E3%81%84%E5%B1%B1%E3%81%AF%2C%20%E5%AF%8C%E5%A3%AB%E5%B1%B1%0AData%201%E5%B9%B4%E3%81%AF%E4%BD%95%E3%81%8B%E6%9C%88%2C%2012%0AData%20%E3%82%AB%E3%82%A8%E3%83%AB%E3%81%AE%E5%AD%90%E3%81%AF%2C%20%E3%82%AA%E3%82%BF%E3%83%9E%E3%82%B8%E3%83%A3%E3%82%AF%E3%82%B7&mode=ab2)

```basic
#console
Dim Q$ As String, A$ As String, K$ As String
Dim I As Long, Ten As Long

For I=1 To 3
    Read Q$, A$
    Print "第"; I; "問 "; Q$
    Input "答え"; K$
    If K$=A$ Then
        Print "正解!"
        Ten=Ten+1
    Else
        Print "ざんねん。答えは "; A$
    End If
Next
Print Ten; "問 正解でした"

Data 日本でいちばん高い山は, 富士山
Data 1年は何か月, 12
Data カエルの子は, オタマジャクシ
```

問題と答えは、下の `Data` に並んでいます。ここを書きかえると、自分のクイズになります。問題を増やしたら、`For I=1 To 3` の `3` も増やしてください。

## AB2 らしいところ

### Data と Read

`Data` に並べたものを、`Read` で前から順に取り出します。`Restore *名前` と書くと、`*名前` と書いた場所の `Data` から読み直せます。[最初のサンプル](/actba64/playground-n88/#7-ab2)で使っています。

ActBa64 でこれが使えるのは、AB2 と N88-BASIC の書き方で動かすときだけです。

### 引数は、書きかえると元の変数も変わる

```basic
#console
Sub Bai(n As Long)
    n = n * 2
End Sub

Dim x As Long
x = 21
Bai(x)
Print x
```

**[このプログラムを開く](/actba64/playground-n88/#code=%23console%0ASub%20Bai%28n%20As%20Long%29%0A%20%20%20%20n%20%3D%20n%20%2A%202%0AEnd%20Sub%0A%0ADim%20x%20As%20Long%0Ax%20%3D%2021%0ABai%28x%29%0APrint%20x&mode=ab2)**

動かすと `42` と出ます。`Bai` の中で `n` を 2 倍にしたら、渡した `x` も 2 倍になりました。AB2 では、何も書かない引数は `ByRef`（変数そのものを渡す）だからです。

### 行番号で始めると N88-BASIC になる

AB2 には、N88-BASIC の書き方で動かすしくみがありました。このページでも、最初の行が行番号で始まっていれば、「ActiveBasic 2.62」のままで N88-BASIC として動きます。**[行番号つきのプログラムを開く](/actba64/playground-n88/#code=10%20REM%20AB2%0A20%20PRINT%20%22HELLO%22%0A30%20CIRCLE%28320%2C240%29%2C100%2C2&mode=ab2)**

```basic
10 REM AB2
20 PRINT "HELLO"
30 CIRCLE(320,240),100,2
```

## まだできないこと

- **窓を出すプログラムは動きません。** `Window` で窓やボタンを作るものは、`API not implemented` と出て止まります。動くのは、`#console` と書いた字だけのプログラムと、行番号つきのプログラムです
- プログラムが書いたファイルは、次に実行するときには残っていません

窓を出す AB2 のプログラムは、Windows に [ActBa64 を入れて]({{< actba64-zip >}})、`-pAB2` を付けてコンパイルしてみてください。

```
actba64 old.abp -pAB2 -o old.exe
```

昔のソースが残っていたら、`#console` のものから「開く」で読んでみてください。Shift_JIS のままで大丈夫です。直したものは「保存」で取っておけます。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
