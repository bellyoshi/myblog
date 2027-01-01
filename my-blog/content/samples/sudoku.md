---
title: "数独ソルバー"
weight: 130
description: "数独の問題を入れると、解を別の窓に出す。ActBa64 で作ったサンプル作品の紹介。"
lead: "数独の問題を入れると、解を別の窓に出す"
genre: "パズル"
featured_image: "/images/samples/sudoku.webp"
more_images: ["/images/samples/sudoku-2.webp"]
keywords: ["ナンプレ", "アルゴリズム", "DLX", "すうどく"]
ops:
  - "マスに 1〜9 を入れる（Tab で次のマス）"
  - "ソルバー: 解く"
lines: 504
src: "lazarus/day015_sudoku"
lazarus_day: 15
post: "/posts/lazarus-day015-sudoku"
download: "/downloads/samples/sudoku.zip"
---

遊ぶ側ではなく、解く側のプログラムです。解が無ければ知らせ、いくつもあれば初めの 1 つを出します。

解き方は、Dancing Links（Algorithm X）という有名な方法です。`DancingLinks.sbp` に、数独と切り離してまとめてあります。
