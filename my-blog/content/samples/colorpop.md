---
title: "ColorPop"
weight: 110
description: "つながった同じ色のブロックを、押してまとめて消す。ActBa64 で作ったサンプル作品の紹介。"
lead: "つながった同じ色のブロックを、押してまとめて消す"
genre: "パズル"
featured_image: "/images/samples/colorpop.webp"
keywords: ["同色消し", "さめがめ", "ブロック"]
ops:
  - "2 つ以上つながったブロックを押す: 消える"
lines: 200
src: "lazarus/day025_colorpop"
lazarus_day: 25
post: "/posts/lazarus-day025-colorpop"
download: "/downloads/samples/colorpop.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/colorpop.abp"
---

消えた所へは、上のブロックが落ちてきます。空いた列は詰まりません。

隣へ隣へとたどって、つながった範囲を探す処理の見本です。
