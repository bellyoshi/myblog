---
title: "ViewerBy2nd v2.0.0 ― C#、Lazarus と来て、ActBa64 で作り直した"
date: 2027-01-02T08:00:00+09:00
draft: false
description: "2 台目のモニターに画像・PDF・動画を映すビューアー ViewerBy2nd を、自作の ActiveBasic コンパイラー ActBa64 で書き直した。C# で始まり、Lazarus に移り、3 つ目の言語で v2.0.0 になった。exe・pdfium.dll・ソース込みの zip を配り、使い方のページも作った。"
tags: ["Actba64", "ActiveBasic", "ViewerBy2nd", "PDF", "Win32", "マルチモニター"]
categories: ["技術"]
author: "ブログ管理者"
---

# ViewerBy2nd v2.0.0

**ViewerBy2nd**（Viewer By 2nd Monitor）は、2 台目のモニターに画像・PDF・動画を映すビューアーです。手元のモニターの「操作画面」でファイルを選び、プロジェクターやテレビにつないだ 2 台目の「スクリーン」に映します。見ている人には、選んだ資料だけが出ます。

その v2.0.0 を、自作の ActiveBasic コンパイラー **ActBa64** で作り直しました。

- **使い方: [Viewer By 2nd Monitor の使い方](/viewerby2nd/)** ― はじめての人はこちらから
- **ダウンロード: [viewerby2nd_v2.0.0.zip](/downloads/viewerby2nd_v2.0.0.zip)**（約 3 MB）
- 新しい版: **[viewerby2nd_v2.0.1.zip](/downloads/viewerby2nd_v2.0.1.zip)**（約 3 MB）。A4 縦の PDF を上半分・下半分と半ページずつ大きく映す「半ページずつ表示」を足し、「ヘルプ > このアプリについて」で版がわかるようにした版です。

## 3 つ目の言語

ViewerBy2nd は、作り直すたびに言語が変わってきました。

| 時期 | 言語 | 版 |
|---|---|---|
| 2021 年〜2023 年 | C#（.NET 6） | 1.08〜1.20.4 |
| 2025 年 | Lazarus（Free Pascal） | 1.21.beta1 |
| 2026 年 | ActBa64（ActiveBasic） | **2.0.0** |

最初の C# 版は、`ViewerBy2nd.Domain` や `ViewerBy2nd.Infrastructure` のようにドメインとインフラを分けた作りで、画面は WPF・Windows Forms・WinUI 3 と何度か試していました。2025 年に Lazarus へ移し、PDF は pdfium、動画は libvlc で読むようにしました。

今回の ActBa64 版は、その Lazarus 版を手本に、ActBa64 の `Forms.sbp` で 1 から書いたものです。ActBa64 のサンプル `samples/viewerby2nd` として育ててきて、動画・設定の保存・WebP・SVG までそろったので、版を 2.0.0 にしました。言語が変わったので、上の桁を上げています。

## 何を使って映しているか

ActBa64 は Win32 API をそのまま呼べるので、Windows に入っている部品をなるべく使いました。ほかに要る DLL は、PDF を読む `pdfium.dll` だけです。

| 種類 | 拡張子 | 読む部品 |
|---|---|---|
| 画像 | jpg / png / bmp | GDI+ |
| 画像 | webp | WIC（Windows のデコーダー）で読み、GDI+ の Bitmap に写す |
| 画像 | svg | Direct2D で一度だけ絵にする |
| PDF | pdf | pdfium.dll |
| 動画 | mp4 / avi / mov / wmv | MFPlay（Media Foundation） |

Lazarus 版では動画に libvlc を使っていましたが、ActBa64 版は Windows に入っている MFPlay にしたので、VLC の DLL 一式を付けなくてよくなりました。プレビューとスクリーンで同じ動画を開き、再生・一時停止・停止とつまみの位置をそろえて動かします。スクリーンに映している間は、プレビューの音を消します。

WebP は GDI+ では読めないので WIC で読み、GDI+ の Bitmap に写してから扱います。こうすると回転や拡大は、ほかの画像と同じ道を通ります。

## できること

- 操作画面でファイルを選んで、2 台目のモニターに映す（「スクリーンに表示」「表示終了」）
- 資料を隠して背景の色だけにする「背景表示」
- 選んだりページをめくったりするたびに映す「操作中に自動表示」
- 回転（90° ずつ）、拡大・縮小（100〜500%）、全体を表示、ウインドウ幅に合わせる
- PDF のページ送り・ページ指定
- ドラッグアンドドロップでファイルを足す
- スクリーンに使うモニターの選択、全画面（<kbd>Esc</kbd> でウインドウに戻る）
- 設定（モニター・全画面・窓の場所・背景色・ファイルの一覧）を `settings.ini` に保存し、次に起動したときに戻す。キーは Lazarus 版と同じなので、Lazarus 版の `settings.ini` もそのまま読めます。

詳しい操作は、[使い方のページ](/viewerby2nd/)に見取り図付きでまとめました。

## Lazarus 版にあって、まだ無いもの

- 背景画像（背景は色だけ）
- 操作画面の大きさの切り替え（スリム / 最小）

## ダウンロード

- **[viewerby2nd_v2.0.0.zip](/downloads/viewerby2nd_v2.0.0.zip)**（約 3 MB）
- 新しい版: **[viewerby2nd_v2.0.1.zip](/downloads/viewerby2nd_v2.0.1.zip)**（約 3 MB）。半ページずつ表示と、版の表示を足した版です。
- **中身:** `viewerby2nd.exe`、`pdfium.dll`、`README.txt`、`LICENSE.txt`、ソース一式（`src`、`.abp` と `.sbp` で約 3,600 行）
- **動く環境:** Windows 10 / 11（64 ビット）。exe と `pdfium.dll` は同じフォルダーに置いたまま使ってください。

### ビルドのしかた

ActBa64 の `src\actba64` で、zip の `src` を `samples\viewerby2nd` に置き、`pdfium.dll` も一緒に置いてから:

```powershell
.\bin\stage2\actba64.exe .\samples\viewerby2nd\project1.abp -o .\samples\viewerby2nd\viewerby2nd.exe
.\samples\viewerby2nd\viewerby2nd.exe
```

GDI+・pdfium・MFPlay を使うので、64 ビットの Windows 向けだけです（`-linux` や `-actba32` では通りません）。
