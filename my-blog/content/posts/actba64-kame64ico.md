---
title: "ActBa64 で作ったアイコン作成ツール「Kame64Ico」v0.0.1（WebP から 32x32 の .ico を作る。ソース付き）"
date: 2026-12-18T21:26:00+09:00
draft: false
featured_image: "/images/kame64ico-01.webp"
description: "ActBa64 で書いた MDI のアイコン作成ツール Kame64Ico v0.0.1。WebP などの画像を開いて正方形の範囲を選ぶと、32x32 に縮めてアイコンへ写す。1 ドットずつ描き直して .ico に保存できる。実際に動かした映像と、ソース込みの zip のダウンロード。"
tags: ["Actba64", "ActiveBasic", "アイコン", "WebP", "WIC", "MDI"]
categories: ["技術"]
author: "ブログ管理者"
---

# Kame64Ico v0.0.1

**Kame64Ico** は ActBa64 で作ったアイコン作成ツールです。WebP などの画像を開き、正方形の範囲を選ぶと **32x32 のアイコン（.ico）** ができます。できたアイコンは 1 ドットずつ描き直せます。

ウインドウの左上と exe には、亀のアイコンが付いています。

## ダウンロード

- **[kame64ico0.0.1.zip](/downloads/kame64ico0.0.1.zip)**（約 77 KB）
- **中身:** `Kame64Ico.exe` と、**ソース一式**（`.pj`・`.abp`・`.sbp`・`.rc`・`.ico`、亀のアイコンを作る `tools\make_icon.py`）、`README.txt`
- **動く環境:** Windows（32 ビットの exe）。WebP を読むには Windows 10 1809 以降の「WebP 画像拡張機能」が要ります（Windows 11 には最初から入っています）。

zip を展開して `Kame64Ico.exe` を実行します。

## 実際に動かしてみた

「ACTBA64 RACE」の絵（WebP）を開いて、亀の顔のまわりを選び、アイコンに変換しました。そのあと、左上を右ボタンで透明にして、ほっぺに赤い線を描き足しています。

<video src="/images/kame64ico-demo.mp4" controls muted loop playsinline preload="metadata" poster="/images/kame64ico-00.webp" style="max-width:100%;height:auto;"></video>

（25 秒・音なし）

起動したところです。左が **アイコン** の子ウインドウ、右が画像を開いた **作業用** の子ウインドウです。作業用には、はじめから真ん中のいちばん大きい正方形が選ばれています。

![起動したところ。左がアイコン、右が作業用](/images/kame64ico-00.webp)

亀の顔を選んで「変換」→「選択範囲をアイコンへ」を選ぶと、105x105 の範囲が 32x32 に縮んでアイコンに入ります。パレットは、アイコンでよく使っている色に入れ替わります。

![亀の顔をアイコンにしたところ](/images/kame64ico-01.webp)

## 使い方

ウインドウは MDI で、子ウインドウは 2 種類あります。

| 子ウインドウ | できること |
|---|---|
| アイコン（1 つだけ） | 32x32 を 1 ドットずつ描く。左ボタンで今の色、右ボタンで消す（透明）。右のパレットを左クリックで色を選ぶ。実寸と 2 倍の見本も出る |
| 作業用（いくつでも） | 画像を見て正方形の範囲を選ぶ。左ドラッグで選ぶ、角のハンドルで大きさを変える、矢印キーで 1 ドット（Shift で 10 ドット）動かす |

手順はこうです。

1. ファイル → **作業用に画像を開く** で画像を開く（ウインドウへドラッグアンドドロップしても開けます）
2. 作業用の窓で、アイコンにしたい所を正方形で選ぶ
3. 変換 → **選択範囲をアイコンへ**
4. アイコンの窓で描き直す
5. ファイル → **アイコンに名前を付けて保存**

ほかのメニューです。

- 編集: すべて消す・左右反転・上下反転
- 色: 色を作る（色の選択ダイアログ）・使っている色をパレットへ
- 変換: いちばん大きい正方形を選ぶ
- ウィンドウ: 重ねて表示・並べて表示

コマンドラインで `Kame64Ico.exe a.ico b.webp` のように渡しても開けます。`.ico` はアイコンで、それ以外は作業用で開きます。

## 中のしくみ

ソースは 6 つのファイル、合わせて 1,700 行ほどです。

| ファイル | 中身 |
|---|---|
| `Kame64Ico.abp` | 起動、MDI の枠と子ウインドウ、アイコンの窓 |
| `IconMenu.sbp` | メニュー |
| `IconCanvas.sbp` | 描く場所・パレット・見本、ドットの書き換え |
| `IconFile.sbp` | .ico を読む・書く |
| `WicLoad.sbp` | WIC で画像を読む |
| `WorkWnd.sbp` | 作業用の子ウインドウ（範囲を選ぶ・32x32 に縮める） |

### 画像は WIC で読む

WebP・PNG・JPEG・BMP・GIF は、Windows に入っている **WIC（Windows Imaging Component）** のデコーダーで読み、32 ビットの BGRA にそろえます。

COM のインターフェースは、本体の無い `Virtual` のメソッドを **vtable の順に並べたクラス** で書いています。使わないメソッドも、順番を合わせるために並べておきます。

```vb
Class IWICImagingFactory
Public
    Virtual Function QueryInterface(riid As VoidPtr, ppv As VoidPtr) As DWord
    Virtual Function AddRef() As DWord
    Virtual Function Release() As DWord
    Virtual Function CreateDecoderFromFilename(wzFilename As VoidPtr, pguidVendor As VoidPtr, dwDesiredAccess As DWord, metadataOptions As DWord, ppIDecoder As VoidPtr) As DWord
    ' …（vtable の順に続く）
End Class
```

### 32x32 への縮め方

選んだ範囲を 32x32 のマスに分け、マスごとに元の絵の受け持ちの範囲の色を **平均** します。色はアルファで重みを付け、アルファの平均が半分より小さいマスは透明にします。

```vb
    n = (x1 - x0) * (y1 - y0)
    WorkAverage = TRANSPARENT_PIX
    If sa / n < 128 Then Exit Function
    ' RGB(Int(..), ..) と Double を直に渡すと 0 になる（コンパイラの不具合）ので Long に入れてから
    r = Int(sr / sa + 0.5)
    g = Int(sg / sa + 0.5)
    b = Int(sb / sa + 0.5)
    WorkAverage = RGB(r, g, b)
```

コメントにあるとおり、作っている途中で ActBa64 のコンパイラの不具合が見つかりました。`RGB()` に `Double` の式を直に渡すと 0 になります（actba64 v0.3.2）。最新版は対応済みです。ここでは `Long` の変数に入れてから渡して避けています。

### パレットはよく使う順

変換したあとは、アイコンで使っている色を **よく使う順** に 32 色並べます。写真から変換すると色が 32 より多くなるので、似た色（RGB の差の合計が 64 より小さいもの）は飛ばします。空きが残ったら、差の基準を半分にして選び直します。白っぽい色ばかりが並ばないようにするためです。

### .ico は自分で組み立てる

保存するのは、1 枚だけの 32x32・32 ビットの .ico です。

```
ICONDIR（6 バイト） + ICONDIRENTRY（16） + BITMAPINFOHEADER（40）
+ 色（BGRA、下の行から 32 x 32 x 4 = 4096） + AND マスク（1 ビット、下の行から 32 x 4 = 128）
```

合わせて 4,286 バイトです。透明のドットは BGRA を 0 にして、AND マスクのビットを立てます。

読めるのは 32x32 の 24 / 32 ビットのアイコンだけです（PNG で詰めた .ico は読めません）。

## ビルドのしかた

ActBa64 の `src\actba64` で、zip の `Kame64Ico` フォルダーを `samples` に置いてから:

```powershell
.\bin\stage2\actba64.exe .\samples\Kame64Ico\Kame64Ico.pj
.\samples\Kame64Ico\Kame64Ico.exe
```

## v0.0.1 でできないこと

- アイコンの大きさは 32x32 だけです（16x16 や 48x48 は作れません）
- 元に戻す（Undo）はありません
- PNG で詰めた .ico は開けません
