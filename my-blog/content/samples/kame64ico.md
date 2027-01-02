---
title: "Kame64Ico"
weight: 240
description: "WebP などの画像から 32×32 のアイコンを作り、1 ドットずつ描き直せる。ActBa64 で作ったサンプル作品の紹介。"
lead: "WebP などの画像から 32×32 のアイコンを作り、1 ドットずつ描き直せる"
genre: "エディター"
featured_image: "/images/kame64ico-01.webp"
keywords: ["アイコン", "画像", "WebP", "MDI", "ico"]
ops:
  - "画像を開いて正方形を選ぶ → 変換"
  - "アイコンの窓: 1 ドットずつ描く"
lines: 1837
src: "Kame64Ico"
post: "/posts/actba64-kame64ico"
download: "/downloads/kame64ico0.0.1.zip"
bugs:
  - text: "`RGB()` に `Double` の式をそのまま渡すと、0 になったり、値が壊れたりしていました。この作品では、`Long` の変数に入れてから渡して避けています。"
    fixed: "0.3.3"
---

画像の中の正方形を選ぶと、縮めてアイコンに写します。できたアイコンは `.ico` で保存できます。

WebP を読むには、Windows に入っている画像の部品（WIC）を使っています。子ウインドウが並ぶ MDI の作りです。
