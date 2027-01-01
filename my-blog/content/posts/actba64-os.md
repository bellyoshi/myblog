---
title: "ActBa64 で OS を書いた ― Windows の exe と Mac の実行ファイルが同じ画面で動く"
date: 2027-01-15T08:00:00+09:00
draft: true
featured_image: "/images/os/screen.webp"
description: "ActBa64 だけで、UEFI から起動する小さな OS を書いた。約 2,600 行で、ActBa64 で作った Windows 用の exe と Mac 用の実行ファイルを、名前を打って動かせる。DLL を EFI に変える方法、API の代役、本物の Windows と Mac との答え合わせの話。"
tags: ["Actba64", "ActiveBasic", "OS", "UEFI", "QEMU", "PE", "Mach-O"]
categories: ["技術"]
author: "ブログ管理者"
---

# ActBa64 で OS を書いた

電源を入れると、こう出ます。

```text
Hello from ActBa64 OS
type help for commands
> a_hello
[run A_HELLO.EXE]
Hello from an app
[exit 0]
```

Windows も Linux も入っていません。起動しているのは、ActBa64 で書いた小さな OS です。

動かしているアプリは、**Windows 用に作ったふつうの exe** です。そして、[Mac 用に作った実行ファイル](/posts/actba64-mac-output/)も、同じ画面で動きます。

![QEMU の画面。.mac と .exe を続けて動かしたところ](/images/os/screen.webp)

## DLL を 1 か所書きかえて、OS にする

今のパソコンは、UEFI というしくみで起動します。UEFI は、ディスクの決まった場所にある `BOOTX64.EFI` を読んで動かします。

この EFI ファイルの形は、Windows の exe や DLL と同じ PE です。関数の呼び方も、64 ビットの Windows と同じです。

ActBa64 は DLL を作れます。そこで、OS を DLL としてコンパイルし、「どこで動くものか」を表す番号を 10（EFI アプリケーション）に書きかえました。これで UEFI が `DllMain` を呼んでくれます。

```basic
Function Export DllMain(hImage As VoidPtr, st As VoidPtr, reserved As VoidPtr) As Int64
    DllMain = 0
    EfiInit(hImage, st)
    PutLine("Hello from ActBa64 OS")
```

OS の本体は 15 個のファイルで約 2,600 行、できた `BOOTX64.EFI` は約 55 KB です。

BASIC で書けない命令が少しだけあります。それは 16 進の機械語をメモリーに書いて呼びます。

## exe を動かすには、Windows のふりをする

exe を動かすには、ファイルをメモリーに並べるだけでは足りません。exe は「`kernel32.dll` の `WriteFile` をください」のような表を持っています。ふつうは Windows が、その表に本物の関数の場所を書きこみます。

この OS には `kernel32.dll` がありません。そこで、同じ名前の代役を ActBa64 で書き、その場所を表に入れます。

代役のない関数もあります。それを呼んだアプリは、名前を出して止まります。

```text
> c_noapi
[run C_NOAPI.EXE]
before
no API: GetModuleFileNameA
[exit 127]
```

止まるのはアプリだけで、OS はそのまま続きます。次に足す代役の名前もわかります。

Mac 用のファイルも考え方は同じです。ファイルの形が Mach-O になり、代役が `libSystem` のものになります。

## 正しく動いたかを、本物に聞く

自作の OS で「それらしく」動いても、合っているとは限りません。そこで、同じアプリを本物でも動かして比べます。

- **exe** は Windows で動かし、出力・終了コード・書いたファイルを比べる
- **Mac 用** は GitHub Actions の Intel の Mac（macOS 15）で動かした記録と比べる

テストは QEMU を見えない所で起動し、キーを送って進めます。この記事を書く前にも動かして、全部通ることを確かめました。VirtualBox でも起動します。

## できること、できないこと

できるのは、文字の表示、キー入力、計算、文字列、クラス、ファイルの読み書き、フォルダー、時計です。書いたファイルはディスクに残ります。

できないことは、もっとあります。

- 窓はない
- 一度に動くアプリは 1 つだけ
- 動かせるのは ActBa64 で作ったアプリだけ。市販のソフトは動かない
- キー入力やディスクの読み書きは、UEFI に頼っている

最後の 1 つは、大きな手ぬきです。ふつうの OS は、起動したら UEFI の手を離れて、自分で機械を動かします。この OS は、離れていません。「OS」と呼ぶには甘いところですが、おかげで約 2,600 行で済みました。

ソースは、まだ公開していません。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
