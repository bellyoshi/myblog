---
title: "Lazarus チャレンジの 40 本を、自分のコンパイラーで作り直した"
date: 2027-01-01T11:00:00+09:00
draft: false
featured_image: "/images/samples/pixel-art.webp"
description: "2026 年の 1 月から 2 月に Lazarus と Pas2JS で毎日 1 本ずつ作ったアプリのうち 40 本を、ActBa64 の Windows アプリに移植した。移植で残したもの、直したもの、見つかったコンパイラーの不具合と、移植しなかった 4 日分の話。"
tags: ["Actba64", "ActiveBasic", "Lazarus", "Pas2JS", "移植", "チャレンジ"]
categories: ["技術"]
author: "ブログ管理者"
---

# Lazarus チャレンジの 40 本を、自分のコンパイラーで作り直した

2026 年の初め、「Lazarus で 100 日間、毎日アプリを作る」と[宣言](/posts/survival-report-lazarus-challenge-2025/)して、[44 日で終わりました](/posts/year-end-2026/)。

あのときのアプリのうち **40 本を、ActBa64 に移植しました**。Pascal で書いたものを、自分のコンパイラーで動く BASIC に書き直したわけです。

[![ピクセルアートで描いた亀](/images/samples/pixel-art.webp)](/samples/pixel-art/)

全部に画面写真と説明のページを付けました。

**[移植した 40 本を見る](/samples/?g=lazarus)**

## ダウンロード

- **[menu100.zip](/downloads/samples/menu100.zip)**（約 2 MB）: 40 本の exe とソースの全部入り
- 1 本ずつの zip は、それぞれの作品のページにあります
- ソースは [GitHub](https://github.com/bellyoshi/ActBa64/tree/main/src/actba64/samples/lazarus) でも読めます

全部入りの zip は、展開して `day019_Menu100` フォルダーの `day019_Menu100.exe` を実行します。一覧から選んで「実行」を押すと、そのアプリが動きます（64 ビットの Windows 用）。

[![40 本を一覧から動かすランチャー](/images/samples/menu100.webp)](/samples/menu100/)

## 何を移したか

| 組 | 本数 | たとえば |
|---|---:|---|
| パズルとゲーム | 12 | [チェス](/samples/chess/)、[数独ソルバー](/samples/sudoku/)、[2048](/samples/2048/)、[量子将棋](/samples/quantum-shogi/) |
| 道具とビューアー | 11 | [MIDI プレーヤー](/samples/midi-player/)、[Zip 圧縮](/samples/create-zip/)、[xlsx ビューワー](/samples/spreadsheet-viewer/) |
| ブラウザーで動いていたもの | 17 | [L-System](/samples/lsystem/)、[簡易インタープリタ](/samples/mini-interpreter/)、[ピアノ](/samples/piano/) |

3 つ目の 17 本は、もとは Pas2JS で作ったブラウザーのアプリです。今度は Windows の窓で動きます。

コードは、テストを除いて約 21,700 行になりました。最初の 1 本を記録したのが大みそかの 23 時 20 分、最後の 1 本が元日の 0 時 10 分です。

もちろん、手で打ったのではありません。**書いたのは Claude** です。1 年前も AI に頼って作っていましたが、今回は相手の言語が、自分で作っているコンパイラーの言語です。

## 44 日なのに 40 本

移していない日が 4 つあります。

- **4 日目のリバーシ**: ActBa64 のサンプルに、[もうリバーシがある](/samples/reversi/)
- **13 日目の 3 目並べ**: 14 日目で完成する、途中の版だった
- **23 日目の PDF ビューワー**: [Viewer By 2nd Monitor](/viewerby2nd/) が PDF を映せる
- **26 日目の Pas2JS**: 動くかどうかを試しただけの日

## 無い部品は自分で作る

Lazarus には、部品がたくさん付いてきます。ActBa64 にはありません。そこで、足りないものは BASIC で書きました。

いちばん大きくなったのは、`.xlsx` の表を見る[スプレッドシートビューワー](/samples/spreadsheet-viewer/)です。約 2,200 行あります。`.xlsx` の正体は、XML を zip で固めたものです。だから、zip の展開と XML の読み取りから書くことになります。

[![くだものの表を開いたスプレッドシートビューワー](/images/samples/spreadsheet-viewer.webp)](/samples/spreadsheet-viewer/)

ほかにも、いろいろ増えました。

- zip を作るための圧縮の計算（Deflate）
- 絵を PNG で書き出す処理
- `apps.json` を読み書きする JSON の部品
- ピアノやかえるの輪唱の、音の波の計算

ブラウザーのアプリだった 17 本は、ボタンやつまみを描く部品のファイル（`Gui.sbp`）を、みな同じ中身で使っています。

## 残した癖、直した癖

作り直してみると、もとのアプリのおかしな所が見えてきます。そのまま残したものと、直したものがあります。

**残したもの**

- [2048](/samples/2048/) の盤が青っぽい。本家の色の番号を写したつもりが、Windows では赤と青が逆に読まれていた。見た目ごと引き継いだ
- [暗号化エディタ](/samples/crypt-editor/)の鍵の作り方。もとのアプリには、暗号の初めの値を書くときに 16 バイトはみ出して、鍵の前半をつぶす不具合があった。直すと昔のファイルが読めなくなるので、同じ鍵になるようにした

**直したもの**

- [倉庫番](/samples/sokoban/)で、ゴールに乗せた箱を押し出すと、ゴールが消えた
- [月間カレンダー](/samples/moon-calendar/)の月齢。大まかな式をやめて、新月の時刻から数えるようにした

## コンパイラーの不具合も見つかった

たくさん書くと、コンパイラーのほうもぼろが出ます。

移植と同じ夜に直したものの 1 つが、`Type` の中に置いた文字列の配列です。

```basic
Type Row
    s[3] As String
End Type

Dim v As Row
v.s[2] = "りんご"
Print v.s[2]
```

「りんご」と出るはずが、**番地の数**が出ていました。文字列どうしをつないだつもりが、番地の足し算になっていたわけです。v0.4.2 で直りました。

このあと表計算を作ったときに見つかったものは、[別の記事](/posts/actba64-hyou-bugs/)にまとめました。

なお、移植した 40 本は、今の v0.4.1 でもビルドできます。

## どこまで確かめたか

40 本のどれにも、窓を出さないで規則や計算を確かめるテストが 1 本ずつ付いていて、すべて通りました。画面写真を撮るときに、40 本とも起動して動かしています。

手で確かめきれていないものもあります。日本語の変換、音の鳴り方、Excel で保存した本物の `.xlsx` などです。おかしな所を見つけたら教えてください。

## 1 年たって

7 月に[チャレンジをやめた理由](/posts/actba64-day000-start/)の 1 つは、「1 日 1 本では、アプリに愛着がわかなかった」ことでした。

その 40 本が、自分のコンパイラーの試し台になって戻ってきました。[経過日数カウンター](/samples/day-counter/)に ActBa64 を作り始めた日を入れると、元日で 164 日目です。

[![2026 年 7 月 22 日から 164 日目](/images/samples/day-counter.webp)](/samples/day-counter/)

ほかの作品も合わせて、[サンプル作品集](/samples/)に並べてあります。名前やジャンルで探せます。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
