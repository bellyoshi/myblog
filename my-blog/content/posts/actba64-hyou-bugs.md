---
title: "表計算を作ったら、コンパイラーの不具合が 5 つ見つかった"
date: 2027-01-02T15:00:00+09:00
draft: false
featured_image: "/images/hyou-format.webp"
description: "ActBa64 のサンプルに小さな表計算を足したら、ActBa64 のほうの不具合が 5 つ見つかった。消える文字列、切れる番地、New の引数。短い例と、直る前と後の結果を並べる。"
tags: ["Actba64", "ActiveBasic", "コンパイラ", "表計算", "デバッグ", "ByRef"]
categories: ["技術"]
author: "ブログ管理者"
---

# 表計算を作ったら、コンパイラーの不具合が 5 つ見つかった

ActBa64 のサンプルに、小さな表計算を足しました。

![桁区切りや色を付けた表](/images/hyou-format.webp)

目的の半分は、コンパイラーを試すことです。長めのプログラムを書けば、短いテストでは通らない所を通ります。結果は、不具合が 5 つでした。

どれも短い例にして、直す前と後のコンパイラーで流しました。下に載せた結果は、そのときのものです。

| | 不具合 | 直る版 |
|---|---|---|
| 1 | `New` した物の中の文字列が消える | v0.4.2 |
| 2 | 番地が 4 バイトに切れる | v0.4.2 |
| 3 | `New` の `ByRef` の引数で落ちる | v0.4.3（準備中） |
| 4 | 32bit で、`New` の `Double` が化ける | v0.4.3（準備中） |
| 5 | エラーに、行番号も理由も出ない | v0.4.3（準備中） |

## 1. New した物の中の文字列が消える

表のセルに「数」と打ったら「0」に化け、そのうち落ちました。

```basic
#console
Class Memo
Public
    title As String
End Class
Dim m[99] As *Memo, i As Long, s As String, t As String, ng As Long
For i = 0 To 99
    m[i] = New Memo()
    m[i]->title = "メモ" + Str$(i)
Next
For i = 1 To 20000
    s = "作業中 " + Str$(i)
Next
ng = 0
For i = 0 To 99
    t = m[i]->title
    If t <> "メモ" + Str$(i) Then ng = ng + 1
Next
Print "消えたメモ:"; ng
```

| v0.4.1 | v0.4.2 |
|---|---|
| `消えたメモ: 69` | `消えたメモ: 0` |

**100 個のうち 69 個が消えていました。**

ActBa64 は、使い終わった文字列を自動で片付けます。まだ使っているかどうかは、変数を見て決めます。ところが、`New` で作った物の中までは見ていませんでした。

はじめは「前からある制約」ということにして、サンプルのほうで避けていました。でも、ActiveBasic 4.24（AB4.24）では消えません。それなら、制約ではなく不具合です。今は `New` した物と `malloc` した場所の中も見ます。

## 2. 番地が 4 バイトに切れる

64bit の番地は 8 バイトです。ポインタの配列から `a[i]->p` でポインタを読むと、下の 4 バイトだけを読んでいました。

`p` に `78187493530` という番地を入れて、読み戻した結果です。

| v0.4.1 | v0.4.2 |
|---|---|
| `878082202` | `78187493530` |

やっかいなのは、Windows ではたいてい正しく動くことです。番地が小さいうちは、上の 4 バイトは 0 なので、切れても同じ数になります。

見つかったのは、表計算の計算部分を Linux でも流したからです。Linux の番地は大きいので、すぐに落ちました。

## 3. New の ByRef の引数で落ちる

```basic
#console
Class Counter
Public
    n As Long
    Sub Counter(ByRef start As Long)
        n = start
    End Sub
End Class
Dim c As *Counter, x As Long
x = 3
c = New Counter(x)
Print c->n
```

| v0.4.2 | v0.4.3（準備中） |
|---|---|
| 何も表示せずに落ちる | `3` |

`ByRef` には変数の**場所**を渡します。`New` だけは、変数の**値**の 3 を渡していました。受け取った側は 3 番地を読みに行って、落ちます。

`Dim c As Counter(x)` と書いたときは、前から正しく動いていました。

## 4. 32bit で、New の Double が化ける

3 を直しているときに、隣も怪しいと思って試したら、本当に壊れていました。

```basic
#console
Class Item
Public
    price As Double
    count As Long
    Sub Item(p As Double, c As Long)
        price = p
        count = c
    End Sub
End Class
Dim a As *Item
a = New Item(2.5, 3)
Print a->price, a->count
```

32bit の exe を作る `-actba32` を付けた結果です。

| v0.4.2 | v0.4.3（準備中） |
|---|---|
| `6.3659873729E-310  0` | `2.5  3` |

`Double` は 8 バイトなのに、4 バイト分の場所しか取っていませんでした。後ろの `3` までずれて 0 になっています。

落ちてくれれば気が付きます。こちらは**黙って違う数を出す**ので、5 つの中でいちばん怖い不具合です。

## 5. エラーに、行番号も理由も出ない

```basic
#console
Function Size(ByRef s As String) As Long
    Size = Len(s)
End Function
Function Title() As String
    Title = "売上の表"
End Function
Print Size(Title())
```

関数の戻り値には場所が無いので、`ByRef` には渡せません。AB4.24 でもエラーです。エラーにするのは正しいのですが、文がこれでした。

```text
error: コード生成に失敗しました (AstToIr)
```

どの行が悪いのか分かりません。v0.4.3 からは、こうなります。

```text
error: a5.abp(8): ByRef のパラメータには変数を渡してください ('Size')
```

**直し方:** いったん変数に受けてから渡します。

```basic
Dim t As String
t = Title()
Print Size(t)
```

## v0.4.2 を使っている方へ

3 と 4 は、今公開している v0.4.2 に残っています。v0.4.3 を出すまでは、次のようにすると避けられます。

- `New` で呼ぶコンストラクターには、`ByRef` の引数を付けない。作ったあとに、ふつうのメソッドで渡す
- `-actba32` では、`New` に `Double` や `Int64` を渡さない。これも、作ったあとにメンバーへ入れる

## 不具合ではなかったもの

数でない値（NaN）を `0` と比べると「等しい」になります。これも怪しいと思いましたが、AB4.24 で流すと同じ結果でした。直さずに、そのままにしています。

## 作ってみるのが、いちばんのテスト

5 つとも、`New` やポインタの短いテストはもうありました。でも、**`New` と `ByRef` を一緒に使う**、**文字列をたくさん作ってから前の物を見る**、といった組み合わせは、実際に何かを作らないと通りません。

直した所には、今回の例と同じ条件のテストを足してあります。

[Lazarus の 40 本を移植したとき](/posts/actba64-lazarus-port/)も、コンパイラーの不具合が見つかりました。次に作るものでも、きっと見つかります。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
