---
title: "Windows で Mac の実行ファイルを作る ― リンカーも codesign も使わずに"
date: 2027-01-12T08:00:00+09:00
draft: true
featured_image: "/images/mac/badon.webp"
description: "ActBa64 に -mac と -mac-arm64 を足した。Windows の上で Mach-O を直接書き、Apple シリコン用の署名も自分で付ける。Mac の上でのセルフホストと、窓を開くところまで。CI では壊れた署名でも動いてしまった、という落とし穴も。"
tags: ["Actba64", "ActiveBasic", "macOS", "Mach-O", "arm64", "コンパイラ", "セルフホスト"]
categories: ["技術"]
author: "ブログ管理者"
---

# Windows で Mac の実行ファイルを作る

ActBa64 v0.4.0 に、`-mac` と `-mac-arm64` を足しました。Windows の上で、Mac の実行ファイルができます。

```text
actba64 hello.abp -mac -o hello          Intel の Mac 用
actba64 hello.abp -mac-arm64 -o hello    Apple シリコン用
```

Xcode も、Apple のリンカーも、`codesign` も使いません。ファイルの中身を、ActBa64 が 1 バイトずつ書きます。

まだ作りかけの機能です。できないことは最後にまとめました。

![macOS 26 で開いた「赤竜の槍」。Windows 用と同じソースから作った](/images/mac/badon.webp)

## まず、いちばん小さいものを動かす

いきなりコンパイラーを直すのは心配でした。どんな形のファイルなら Mac が動かしてくれるのか、わからないからです。

そこで、`Hello from ...` と表示して終わるだけのファイルを、小さな Python のスクリプトで作りました。それを GitHub Actions の Mac で動かします。署名のあるもの、ないもの、わざと壊したものを並べて、どれが動くかを見ました。

結果は、**全部動きました**。

壊した署名まで動いたのは、うれしくない結果です。調べると、CI の Mac は、システムを守るしくみ（SIP）が切ってありました。ふつうの Mac より甘いのです。「CI で動いた」は、「手元の Mac でも動く」の証拠になりません。

そこで署名は、動くかどうかではなく、`codesign --verify --strict` で確かめることにしました。こちらは、1 バイト変えたファイルをきちんと見分けます。

## 署名を自分で付ける

Apple シリコンの Mac は、署名のない arm64 のプログラムを動かしません。ただ、証明書の要らない簡単な署名（ad-hoc）でよいので、自分で作れます。

やることは、ファイルを 4 KB ごとに区切って、それぞれの SHA-256 を並べるだけです。ActBa64 がこれを書くので、Windows で作ったファイルにも初めから署名が付いています。

## Linux 版の上に乗せる

Mac のために、Windows の API の代わりを全部書き直したわけではありません。ActBa64 には、もう `-linux` があります。Linux 用の代わりをそのまま使い、いちばん下でカーネルを呼ぶ所だけを、Mac の `libSystem` を呼ぶ形に替えました。

窓も同じです。Linux 版が呼ぶ X11 の関数のうち、使っているものだけを、同じ名前で Mac 用に作りました。中では Cocoa と CoreText を呼びます。上の層は、自分が Mac にいることをほとんど知りません。

![部品と確認の窓。macOS 26](/images/mac/forms.webp)

## Mac の上で、自分自身をコンパイルする

次は、Mac で動く ActBa64 に、ActBa64 自身をコンパイルさせました。

- Mac 用の自分自身
- Windows 用の `actba64.exe`
- Linux 用の `actba64`

どれも、Windows で作ったものと**バイト単位で同じ**になりました。Intel の CI の Mac で、1 回のビルドは 15 秒ほどでした。

ほかのテストも、Intel の Mac では 594 本すべてが通っています。

## まだできないこと

- 日本語の入力（IME）とクリップボード
- `.app` の形にすること
- Retina の細かい文字（今は点をそのまま拡大する）

Windows で作ったファイルには「実行してよい」という印が付かないので、Mac で `chmod +x hello` としてから動かします。ダウンロードしたファイルを開くときの警告も、ad-hoc の署名では消えません。

Mac で動く ActBa64 そのものは、まだ配っていません。確かめたのはどれも GitHub Actions の Mac です。

このファイルは、あとで思いがけない所でも動くことになりました。自作の OS です。その話は、次の記事に書きます。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
