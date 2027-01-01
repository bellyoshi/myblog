---
title: "ホワイトボード"
weight: 270
description: "四角・丸・線を置いて、つかんで動かせる図形の板。ActBa64 で作ったサンプル作品の紹介。"
lead: "四角・丸・線を置いて、つかんで動かせる図形の板"
genre: "エディター"
featured_image: "/images/samples/whiteboard.webp"
keywords: ["図形", "お絵かき", "オートシェイプ", "クラス"]
ops:
  - "図形を選んで引く: 置く"
  - "「選択」で図形を引く: 動かす"
  - "色のます: これから置く図形の色"
lines: 678
src: "lazarus/day033_whiteboard"
lazarus_day: 33
post: "/posts/lazarus-day033-pas2js-whiteboard"
web_original: "/apps/day033/"
download: "/downloads/samples/whiteboard.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/whiteboard.abp"
---

四角・丸・線をそれぞれクラスで表しています。継承の使いどころがわかる例です（`Shapes.sbp`）。

丸と斜めの線は、2 倍の大きさで描いてから縮めて、なめらかに見せています。
