---
title: "ActBa64 でブラウザーを作る ― URL から画面に描くまで（v0.0.1・ソース付き）"
date: 2026-12-20T21:00:00+09:00
draft: false
description: "ActBa64 のサンプルとして、ウェブブラウザーを一から書いた。URL を分け、HTTP でページを取り、HTML と CSS を読み、箱を並べて画面に描く。画像・フォーム・https・JavaScript も動き、このブログのコンパイラーのページで exe を作って保存し、実行するところまでできた。v0.0.1 を exe とソース込みの zip で配る。"
tags: ["Actba64", "ActiveBasic", "ブラウザ", "HTML", "CSS", "JavaScript", "HTTP", "Win32"]
categories: ["技術"]
author: "ブログ管理者"
---

# ActBa64 でブラウザーを作る

ActBa64 のサンプルに、ウェブブラウザーを足しました（samples/browser）。ActBa64 で一から書いたもので、ほかのブラウザーの部品は使っていません。アドレス欄に URL を入れると、ページを取ってきて画面に描きます。

これから何回か続く記事の、出発点になるものです。

## ダウンロード

- **[actba64browser0.0.1.zip](/downloads/actba64browser0.0.1.zip)**（約 350 KB）
- 新しい版: **[actba64browser0.0.8.zip](/downloads/actba64browser0.0.8.zip)**（約 390 KB）。JavaScript で大きなスクリプト（11 MB ほど）も読み、長い計算でも止めず、その計算を x64 の機械語にして（JIT）速くし、計算の間も窓が止まらない版です。ページの中で ActBa64 自身もビルドできます（[v0.0.7](/downloads/actba64browser0.0.7.zip)・[v0.0.6](/downloads/actba64browser0.0.6.zip)・[v0.0.5](/downloads/actba64browser0.0.5.zip)・[v0.0.4](/downloads/actba64browser0.0.4.zip)・[v0.0.3](/downloads/actba64browser0.0.3.zip)・[v0.0.2](/downloads/actba64browser0.0.2.zip) もあります）
- **中身:** `browser.exe`（v0.0.1）と、**ソース一式**（`browser.abp`・各段の `.sbp`・段ごとのテスト `*_test.abp`）、`README.txt`
- **動く環境:** Windows（64 ビットの exe）。画像は GDI+、https は WinHTTP を使うので、どちらも Windows に入っているものです。

zip を展開して `browser.exe` を実行し、上のアドレス欄に URL を入れて Enter を押します。ページの JavaScript がファイルをダウンロードさせると、ダウンロードのフォルダー（環境変数 `ACTBA64_DOWNLOAD_DIR` があればそこ）に保存します。

### ビルドのしかた

ActBa64 の `src\actba64` で、zip の `browser` フォルダーを `samples` に置いてから:

```powershell
.\bin\stage2\actba64.exe .\samples\browser\browser.abp -o .\samples\browser\browser.exe
.\samples\browser\browser.exe
```

## ページが画面に出るまで

ブラウザーの中は、次の順に流れています。1 つの段が 1 つのファイルです。

```
URL ─ Url.sbp        host・port・path に分ける
 └ Http.sbp          サーバーにつないでページを取る
 └ HtmlToken.sbp     HTML をトークン（タグと文字）に分ける
 └ Dom.sbp           トークンから DOM のツリーを作る
 └ CssToken.sbp / CssParse.sbp   CSS を読んでルールにする
 └ Style.sbp         ルールを DOM に当てはめ、要素ごとのスタイルを決める
 └ Layout.sbp        ブロックを積み、文字を行に並べて、箱の位置を決める
 └ browser.abp       箱を窓に描く
```

段ごとにテストのプログラム（url_test・dom_test・style_test・layout_test など）があり、窓を出さずに確かめられます。

| 段 | 主なファイル | 行 |
|---|---|---:|
| URL・HTTP | Url.sbp・Http.sbp | 690 |
| HTML・DOM | HtmlToken.sbp・Dom.sbp | 1,228 |
| CSS・スタイル | CssToken.sbp・CssParse.sbp・Style.sbp | 1,520 |
| レイアウト・フォント・画像 | Layout.sbp・Font.sbp・Image.sbp | 1,002 |
| フォーム | Form.sbp | 353 |
| JavaScript | JsParse.sbp・JsRun.sbp・JsRegex.sbp | 約 7,600 |
| 窓 | browser.abp | 1,219 |

## 作った順に

**1 日目は、文字のページを描くところまで。** URL を分ける、HTTP でページを取る、HTML を DOM にする、CSS を当てはめる、ブロックと行を並べる、窓に描く、と順に作りました。そのあと、リンクをクリックして移る・前のページに戻る、margin・border・padding、`text-align`、`<img>` の画像（GDI+ で PNG・JPEG・GIF・BMP を読む）と足していきました。

**2 日目は、使えるブラウザーへ。**

- **フォーム。** 文字の欄と select は本物の EDIT・COMBOBOX をページの上に置くので、日本語も入力できます。ボタン・チェックボックス・ラジオボタンは自分で描きます。GET と POST で送れます。
- **https。** http は自分のソケットで話しますが、https は暗号の部分を Windows の WinHTTP に任せました。受け取ったものを http のときと同じ形にそろえるので、あとの段は変わりません。
- **JavaScript。** ページの `<script>` を動かします。最初は四則と関数くらいの小さなものでしたが、作り直して、アロー関数・テンプレート文字列・正規表現・BigInt・class・try / catch・switch・for-of などを読めるようにしました。`document.getElementById`・`addEventListener("click")`・`textContent`・`style` など、DOM を書きかえるものもあります。

## このブログのコンパイラーのページで試す

このブログには、[ブラウザーだけで exe を作るページ](/posts/mbc-in-browser/)があります。ミニ BASIC のコンパイラーを JavaScript で書いたもので、書いたプログラムを x64 の exe にして、ダウンロードさせます。

自作のブラウザーでこのページを開き、fib・collatz・perfect の例で「exe を保存」を押しました。

1. ページの JavaScript が、ブラウザーの中で exe のバイト列を作る
2. Blob の URL にして、`<a download>` を `click()` する
3. 自作のブラウザーがそれを受けて、ダウンロードのフォルダーに保存する
4. .exe なら「実行しますか？」と聞き、はいならコマンドプロンプトで動かす

保存された exe は、Node.js で同じコンパイラーから作ったものと**1 バイトも違わず**、動かすと正しい答えが出ました。

## v0.0.1 でできないこと

- CSS の `background-image`
- `<label>` をクリックして部品を選ぶこと、ファイルの送信
- JavaScript の `arguments`。数は 15 けたまでで出す（Node.js は 17 けた）

ActBa64 で作ったブラウザーの中で、JavaScript のコンパイラーが exe を作る。ここまで来たら、もっと大きなことを試したくなります。次回は、そのもっと大きな目標の話です。
