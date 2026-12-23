---
title: "3,500 行で自分自身をコンパイルする ― 64 ビットのミニマム・セルフホスト「ab64」"
date: 2026-12-19T21:29:00+09:00
draft: false
description: "ActBa64 を最初の一歩（stage0）にして、自分自身をビルドできる 64 ビットのコンパイラー・アセンブラー・リンカー・ドライバー 4 本を、合わせて約 3,500 行の ActiveBasic で作った。セルフホストに要らない For や Print を削り、手書きのアセンブリもなくした。JavaScript 版も作り、出力がバイト単位で一致することを確かめた。"
tags: ["Actba64", "ActiveBasic", "セルフホスト", "コンパイラ", "アセンブラ", "リンカ", "x64", "PE", "JavaScript"]
categories: ["技術"]
author: "ブログ管理者"
---

# 3,500 行で自分自身をコンパイルする

[ActiveBasic セルフホスト講座](/selfhost/)では、ActiveBasic 4.20 で書いた 32 ビットのコンパイラーが、自分自身をコンパイルできるようになるまでをたどりました。道具は 4 本、合わせて約 7,000 行です。先日はそれを [JavaScript に移して、ブラウザーで動かせる](/selfhost/web/)ようにもしました。

今回はその 64 ビット版です。ただし 32 ビット版をそのまま移すのではなく、**教育用に小さく作り直しました**。名前は **ab64** です。

- 出すのは 64 ビットの Windows の exe（PE32+）
- 4 本合わせて **約 3,500 行**の ActiveBasic。手書きのアセンブリは 1 行もない
- 最初の一歩（stage0）は ActBa64 でビルドし、そのあとは自分で自分をビルドする

## 4 本の道具

```
ab64pc  X.pj -o X.exe          .pj に書いたソースをつなぎ、下の 3 本を順に呼ぶ
  ab64c    X.abp  X.s           Basic → x64 アセンブリ（GNU as の Intel 記法）
  ab64asm  X.s    X.obj         アセンブリ → AMD64 COFF
  ab64link -o X.exe X.obj       COFF → PE32+
```

32 ビット版と同じく、コンパイラー・アセンブラー・リンカーを別々の exe にしてあります。間にできる `.s` と `.obj` がふつうのファイルなので、途中をのぞいて確かめられます。

| ファイル | 行 | 中身 |
|---|---:|---|
| sys.abp / lib.abp | 334 | API の宣言、ファイルの読み書き、出力バッファー、4 本で共通の小道具 |
| ab64c_lex / ab64c_expr / ab64c_stmt / ab64c.abp | 1,256 | コンパイラー。字句と記号表、式、文 |
| ab64asm_parse / ab64asm.abp | 1,202 | アセンブラー。行を読む部分と、機械語にする部分 |
| ab64link.abp | 515 | リンカー |
| ab64pc.abp | 125 | ドライバー |
| rt.abp | 77 | 実行時ライブラリー（文字列の足し算など） |

1 つのファイルが 1,000 行をこえないように、意味の切れ目で分けてあります。本の 1 章で 1 ファイルを読める大きさです。

## .pj はソースの一覧だけ

ActBa64 のプロジェクトファイル（.pj）には、出力先やプラットフォームなど、いろいろな行があります。ab64 が読むのはソースの一覧だけなので、.pj もそれだけにしました。

```
#SOURCE
sys.abp
lib.abp
ab64c_lex.abp
ab64c_expr.abp
ab64c_stmt.abp
ab64c.abp
```

`#SOURCE` の行だけは残してあります。ActBa64 もこの .pj をそのまま読めるので、stage0 は ActBa64 で作れます。

## 削ったもの

セルフホストに要るのは、「この 4 本のソースを書ける言語」だけです。そこで、使わないものは思い切って削りました。

| 削ったもの | 代わりに |
|---|---|
| `For` … `Next` | `While` … `Wend` と `i = i + 1` |
| `Not x` | `x = 0` |
| `Xor` | もともと使っていなかった |
| 変数の前の `-x` | `0 - x` |
| `Print` | lib.abp の `PutLine(s)`（WriteFile で書く） |
| `Str$(n)` | lib.abp の `NumStr$(n)`（Basic で書いた） |
| `ByVal` | 書かない（いつも値渡し） |
| リンカーの DLL 探し | API は kernel32.dll だけ |

残った型は `Long`・`Byte`・`String`・`VoidPtr` の 4 つ、文は `If` と `While` と `Exit` くらいです。それでもコンパイラーを書くには足ります。

## 手書きのアセンブリをなくす

最初は、文字列の足し算や `Mid$` などを手書きのアセンブリ（rt64.s）で用意していました。けれども、これだと「全部 Basic で書いた」とは言えません。

そこで、実行時ライブラリーも Basic で書き直しました（rt.abp）。ab64 の `String` は、0 で終わる文字列へのポインターです。足し算は、kernel32 の関数を呼ぶだけで書けます。

```basic
' a + b
Function RtCat(a As VoidPtr, b As VoidPtr) As VoidPtr
    Dim na As Long
    Dim nb As Long
    Dim p As VoidPtr
    na = rt_lstrlenA(a)
    nb = rt_lstrlenA(b)
    p = RtAlloc(na + nb)
    rt_RtlMoveMemory(p, a, na)
    rt_RtlMoveMemory(p + na, b, nb)
    RtCat = p
End Function
```

コンパイラーは、`a + b` が文字列どうしなら `RtCat` を呼ぶ機械語を出します。rt.abp は ab64pc がプログラムの最後に自動で足すので、.pj には書きません。ActBa64 は自分の String を持っているので、stage0 では rt.abp を使いません。

## 64 ビットでつまずくところ ― スタックの 16 バイト

64 ビットの Windows では、関数を呼ぶ瞬間に **rsp が 16 の倍数**になっていなければなりません。ab64c はスタックに値を積んで式を計算するので、積んだ数によって rsp がずれます。

そこで、コンパイラーは今いくつ積んでいるか（`gDepth`）を数えておき、呼ぶ前に 8 バイト足してそろえます。

```basic
Sub CallFn(target As String, n As Long)
    Dim s As Long
    Dim i As Long
    s = 4
    If n > 4 Then s = n
    s = s * 8
    If ((gDepth * 8 + s) Mod 16) <> 0 Then s = s + 8
    Emit("sub rsp, " + NumStr$(s))
    ' （引数を [rsp+8i] に写し、rcx・rdx・r8・r9 に入れて call）
```

じつはこの作業の途中で、ActBa64 そのものにこの種の不具合が見つかりました。文字列の足し算の右側で `CreateFileA` を呼ぶと落ちる、というものです。値を積んだまま呼ぶときに、rsp をそろえていませんでした。こちらは ActBa64 側で直しました。

## セルフホストできたかの確かめ方

```
stage0 = ActBa64 が .pj から作った 4 本
stage1 = stage0 の ab64pc が作った 4 本
stage2 = stage1 の ab64pc が作った 4 本
```

stage1 と stage2 で、つないだソース・`.s`・`.obj`・`.exe` がすべて**バイト単位で同じ**になりました。自分で自分を作っても、もう変わらないということです。新しく clone したフォルダーで stage3 まで作っても同じでした。

exe の大きさはこうなりました。

| 道具 | stage0（ActBa64 が作った） | stage2（ab64 が作った） |
|---|---:|---:|
| ab64c.exe | 359,936 | 54,272 |
| ab64asm.exe | 360,448 | 53,248 |
| ab64link.exe | 331,776 | 28,672 |
| ab64pc.exe | 312,832 | 18,944 |

ActBa64 の exe は、ガベージコレクションなどの実行時ライブラリーを持っているので大きくなります。ab64 の exe は、使う API が kernel32.dll の 13〜17 個だけです。

ほかに確かめたこと:

- アセンブラーの出す `.obj` は、同じ `.s` を GNU as でアセンブルしたものと中身が一致する（ジャンプを短くするか長くするかの判断も同じ）
- テスト 30 本（プログラム 7、エラー 22、アセンブラー 1）が stage1 でも stage2 でも通る

## JavaScript 版

最後に、4 本を手で JavaScript に移しました（約 1,900 行）。関数の名前と形は Basic のままにしてあるので、2 つを並べて読めます。

| Basic | JavaScript |
|---|---|
| lib.abp | lib.js（出力バッファーは `Out` クラス） |
| ab64c_*.abp | ab64c.js |
| ab64asm_parse.abp / ab64asm.abp | ab64asm.js |
| ab64link.abp | ab64link.js |
| ab64pc.abp | ab64pc.js |

JavaScript 版に同じ入力を渡し、stage2 の exe が出したものと比べると、`.s`・`.obj`・`.exe` が 71 組すべてバイト単位で一致しました。

32 ビット版と同じように、ブラウザーで動かすページもこれから作る予定です。

## これから

32 ビット版の講座は「動いているコンパイラーのソースを読む」ものでした。ab64 は最初から教材として作ったので、次は「1 から書いて、自分で自分をコンパイルさせる」流れで説明できそうです。
