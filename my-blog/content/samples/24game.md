---
title: "24Game"
weight: 150
description: "4 つの数を ＋－×÷ でつないで 24 にする。ActBa64 で作ったサンプル作品の紹介。"
lead: "4 つの数を ＋－×÷ でつないで 24 にする"
genre: "パズル"
featured_image: "/images/samples/24game.webp"
keywords: ["計算", "算数", "脳トレ"]
ops:
  - "数 → 演算子 → 数 の順に押す"
  - "新しい問題: 別の 4 つの数"
lines: 534
src: "lazarus/day040_24game"
lazarus_day: 40
post: "/posts/lazarus-day040-pas2js-24game"
web_original: "/apps/day040/"
download: "/downloads/samples/24game.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/24game.abp"
---

2 つの数が、計算の答え 1 つに変わります。最後に 24 が残れば正解です。

出てくるのは、必ず 24 にできる組だけです。解けるかどうかの判定は `GameCore.sbp` にあります。
