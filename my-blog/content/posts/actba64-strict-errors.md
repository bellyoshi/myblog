---
title: "黙って通すのをやめた ― ActBa64 v0.4.0 でエラーになる 4 つの書き方"
date: 2027-01-04T08:00:00+09:00
draft: true
description: "ActBa64 v0.4.0 から、ByRef の型違い、引数の不足、名前の綴り、二重定義を ActiveBasic 4.24 と同じくエラーにした。今まで黙って通り、隣の変数まで書きかえていた例と、直し方を紹介する。"
tags: ["Actba64", "ActiveBasic", "互換性", "コンパイラ", "ByRef"]
categories: ["技術"]
author: "ブログ管理者"
---

# 黙って通すのをやめた

v0.3.9 で通っていたソースが、v0.4.0 からエラーになることがあります。わざとそうしました。

今までの ActBa64 は、ActiveBasic 4.24（AB4.24）がエラーにする書き方を、何も言わずに通していました。親切に見えますが、間違いも黙って通ります。

下の例は、v0.3.9 と v0.4.1 の両方でコンパイルして確かめました。

## 1. ByRef に、型の違う変数を渡す

いちばん怖いのがこれです。

```basic
#console
Dim b[3] As Byte
Sub SetIt(ByRef x As Long)
    x = 1000
End Sub
b[0] = 1
b[1] = 2
b[2] = 3
b[3] = 4
SetIt(b[0])
Print b[0]; b[1]; b[2]; b[3]
```

渡したのは `b[0]` だけです。ところが v0.3.9 では、こう表示されました。

```text
232 3 0 0
```

**4 つとも変わっています。** `ByRef` は変数の場所を渡します。`Long` は 4 バイトなので、受け取った側は、1 バイトの `b[0]` から 4 バイト分を書いてしまいます。

今はこうなります。

```text
error: byref.abp(10): 型が違います: 変数の型が ByRef の仮引数と違います（'SetIt'）
```

**直し方:** `Long` の変数に写してから渡し、終わったら戻します。

## 2. 引数が足りない

```basic
Function Area(w As Long, h As Long) As Long
    Area = w * h
End Function
Print Area(10)
```

v0.3.9 は、足りない引数を 0 にして、`0` と表示しました。面積が 0 になった理由を探すのは大変です。

```text
error: args.abp(5): "Area" のパラメータ指定が間違っています
```

**直し方:** 引数を全部書きます。

## 3. 関数の名前の大文字と小文字が違う

`Sub Foo()` を `foo()` と呼んだり、`Abs(-3)` を `ABS(-3)` と書いたりすると、エラーになります。

```text
error: sp.abp(5): API / 関数 'foo' が見つかりません
error: sp.abp(6): API / 関数 'ABS' が見つかりません
```

細かいことに見えますが、区別しないと困る例がありました。

```basic
Class Book
Public
    pageCount As Long
    Function PageCount() As Long
        PageCount = pageCount
    End Function
End Class
```

関数 `PageCount` が、変数 `pageCount` を返します。`pageCount` に 12 を入れて呼ぶと、v0.3.9 の答えは `0` でした。2 つの名前を同じものとして読んでいたからです。今は `12` になります。

`Print` や `Dim` などの命令は、今までどおり、大文字でも小文字でもかまいません。

**直し方:** 定義と同じ綴りで書きます。

## 4. 同じ変数を 2 回 Dim する

```basic
Dim n As Long
n = 5
Dim n As Long
Print n
```

v0.3.9 は `5` と表示しました。今は `'n' はすでに定義されています` になります。`If` やループの中の `Dim` も、手続き全体で 1 つに数えます。

**直し方:** 2 回目の `Dim` を消します。

## 変わらないもの

- N88-BASIC のソース（`-pN88`）と ActiveBasic 2.62 のソース（`-pAB2`）は、今までどおりです
- `ByRef` の違いのうち、AB4.24 だけがエラーにするもの（別の `Type` の変数など）は、警告にとどめました。古い ActiveBasic の書き方も通すためです

## 同じ版で直した、逆の例

黙って捨てていた文もありました。

```basic
For i = 1 To 2
    Print i
Next : Print 5
```

v0.3.9 は、`Next` の後ろの `Print 5` を捨てていました。今は `5` も表示します。

[200 + 100 が 44 になる話](/posts/actba64-ab424-compat/)と同じで、怖いのはエラーが出ることより、何も言わずに違う答えが出ることです。

エラーの行が多くて困ったら、まず `ByRef` のものから見てください。隠れていた不具合かもしれません。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
