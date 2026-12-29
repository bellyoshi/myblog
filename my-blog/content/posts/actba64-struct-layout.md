---
title: "GetIconInfo を呼ぶと落ちる ― 64 ビットでずれていた構造体を、Windows SDK と比べて直す"
date: 2026-12-30T08:00:00+09:00
draft: false
description: "64 ビットのプログラムで GetIconInfo を呼ぶと落ちた。原因は ICONINFO のハンドルを Long で宣言していたこと。20 バイトのつもりの構造体に、Windows は 32 バイト書いていた。Windows SDK の sizeof と offsetof を使って全部の構造体を比べ、17 個を直した話。"
tags: ["Actba64", "ActiveBasic", "Win32", "構造体", "64ビット", "x64", "テスト"]
categories: ["技術"]
author: "ブログ管理者"
---

# GetIconInfo を呼ぶと落ちる

アイコンの情報を調べるだけのプログラムです。

```basic
#console
Dim ii As ICONINFO
FillMemory(VarPtr(ii), SizeOf(ICONINFO), &HCC)
GetIconInfo(LoadIcon(0, IDI_APPLICATION), ii)
Print "hbmMask  "; Hex$(ii.hbmMask)
Print "hbmColor "; Hex$(ii.hbmColor)
```

ActBa64 の v0.3.7 で 64 ビットの exe にすると、これがアクセス違反で落ちました。

書き方はまちがっていません。まちがっていたのは、ActBa64 に付いてくる標準ヘッダーの `ICONINFO` でした。v0.3.8 で直しています。

## 20 バイトの箱に、32 バイト書かれる

v0.3.7 のヘッダーは、こうなっていました。

```basic
Type ICONINFO
    fIcon As Long
    xHotspot As Long
    yHotspot As Long
    hbmMask As Long
    hbmColor As Long
End Type
```

`hbmMask` と `hbmColor` はビットマップのハンドルです。32 ビットの Windows では 4 バイトなので、`Long` で合っています。

64 ビットでは、ハンドルは **8 バイト**です。しかも 8 バイトの値は、8 の倍数の場所に置かれます。

| メンバ | v0.3.7 の位置 | Windows の位置（64 ビット） |
|---|---:|---:|
| `fIcon` | 0 | 0 |
| `xHotspot` | 4 | 4 |
| `yHotspot` | 8 | 8 |
| `hbmMask` | 12 | 16 |
| `hbmColor` | 16 | 24 |
| 全体の大きさ | 20 | 32 |

プログラムは 20 バイトしか用意していないのに、Windows は 32 バイトのつもりで書きます。

## はみ出した所を見る

構造体の後ろに目印を置いて、確かめてみます。

```basic
Type IconBox
    ii As ICONINFO
    guard[15] As Byte
End Type

Dim b As IconBox, i As Long
FillMemory(VarPtr(b), SizeOf(IconBox), &HCC)
GetIconInfo(LoadIcon(0, IDI_APPLICATION), b.ii)
For i = 0 To 15
    Print Hex$(b.guard[i]); " ";
Next
```

全体を `CC` で埋めてから呼びます。`guard` は触っていないので、`CC` のままのはずです。

```
v0.3.7:  FF FF FF FF 42 13 5 A 0 0 0 0 CC CC CC CC
v0.3.9:  CC CC CC CC CC CC CC CC CC CC CC CC CC CC CC CC
```

v0.3.7 では、後ろの 12 バイトが書きかわっています。32 - 20 で、ちょうど 12 です。最初のプログラムでは、`ii` の後ろにあった別のデータが壊れていました。

## 落ちないほうが、こわい

目印を付けたほうのプログラムは、落ちません。後ろに余裕があるからです。では、読んだ値は正しいのでしょうか。

ハンドルの種類を返す `GetObjectType` に渡してみます。ビットマップなら 7、ハンドルでなければ 0 が返ります。

| | `hbmMask` | `hbmColor` |
|---|---:|---:|
| v0.3.7 | 0 | 7 |
| v0.3.9 | 7 | 7 |

v0.3.7 の `hbmMask` は、Windows が何も書かないすき間を読んでいました。

`hbmColor` は 7 なので、合っているように見えます。でも 16 バイト目にあるのは **`hbmMask` のほう**です。色のビットマップのつもりで、マスクのビットマップを使うことになります。エラーは出ません。絵がおかしくなるだけです。

## 全部調べる

1 個見つかったなら、ほかにもあるはずです。でも、ヘッダーを目で見比べていくのは無理があります。見落としますし、私が正しい値を覚えているわけでもありません。

そこで、正しい値は Windows SDK に聞くことにしました。

1. ActBa64 で空のプログラムを `-debug` 付きでコンパイルする。デバッグ情報に、全部の型の大きさと、メンバの位置と幅が出る
2. 同じ名前の型について、`sizeof` と `offsetof` を表示する C++ のプログラムを自動で作り、Visual C++ でコンパイルして動かす
3. 2 つを比べて、ちがう所を並べる

これを 64 ビットと 32 ビットの両方でやります。ずれていたのは **17 個**でした。

| ずれていた出力 | 構造体 |
|---|---|
| 64 ビットだけ | `ICONINFO` `COPYDATASTRUCT` `TBBUTTON` `LOGBRUSH` `WSADATA` `SERVENT` `COMPAREITEMSTRUCT` `DELETEITEMSTRUCT` `HELPINFO` `MENUITEMINFO` `MSGFILTER` `STATSTG` |
| 32 ビットだけ | `SHFILEOPSTRUCT` |
| 両方 | `CHARFORMAT2` `NMLVKEYDOWN` `XAUDIO2_BUFFER` `XAUDIO2_VOICE_STATE` |

## ずれ方は、ひとつではなかった

### 8 バイトのはずが 4 バイト

いちばん多いのが、`ICONINFO` と同じ形です。`COPYDATASTRUCT` の `dwData` や、`LOGBRUSH` の `lbHatch` がそうでした。

名前が `dw` で始まるので `DWord` に見えますが、SDK での型は `ULONG_PTR`、つまり「ポインターと同じ幅の整数」です。32 ビットのころは `DWord` と同じ 4 バイトだったので、ちがいが見えませんでした。

### 大きさが同じでもまちがい

`MENUITEMINFO` は、直す前も直した後も 72 バイトです。`dwItemData` は 4 バイトでしたが、後ろに 4 バイトのすき間ができて、大きさも位置も合っていました。

でも、ここにポインターを入れると上の半分が消えます。大きさと位置だけでなく、**幅**も比べたので見つかりました。

### 詰めて置く構造体

`NMLVKEYDOWN` は、リストビューでキーが押されたときに届く構造体です。

```basic
Type Align(1) NMLVKEYDOWN
    hdr As NMHDR
    wVKey As Word
    flags As DWord
End Type
```

ふつうなら、`Word` の後ろに 2 バイトのすき間を空けて `DWord` を置きます。ところが SDK は、この構造体だけ、すき間なしに詰めるよう指定しています。メンバの型は全部合っているのに、`flags` の位置が 2 バイトずれていました。

型をいくらにらんでも気づけません。コンパイラーに聞いてよかったと思った 1 つです。

## 直して、テストにする

直し方は地道です。4 バイトだったメンバを、64 ビットのときだけ 8 バイトになる型に替えました。

```basic
Type ICONINFO
    fIcon As Long
    xHotspot As Long
    yHotspot As Long
    hbmMask As _System_LongPtr
    hbmColor As _System_LongPtr
End Type
```

32 ビットのメンバの型は変えていません。

比べる道具には、結果をテストのソースとして書き出す機能も付けました。111 個の型について、大きさ・位置・幅を SDK の値と比べます。次にだれかがヘッダーを直してずらしたら、テストが知らせてくれます。

`GetIconInfo` のような本物の API も呼んで、後ろを書きかえないことを確かめるテストも足しました。

## v0.3.7 までを使っている人へ

v0.3.8 からは直っています。[新しい版をダウンロード]({{< actba64-zip >}})して、コンパイルし直してください。

次のようなソースは、見直しが要ることがあります。

- 構造体の大きさを、`SizeOf` ではなく数で書いている
- メンバを順に並べて初期化している

自分で `Type` と `Declare` を書いて API を呼ぶ人は、ハンドル・ポインター・`ULONG_PTR`・`LPARAM` のメンバを確かめてみてください。`Long` や `DWord` になっていたら、64 ビットでは同じことが起きます。

落ちてくれれば、まだいいほうです。
