---
title: "動くリバーシ"
weight: 190
description: "石を置くかわりに、盤の石を 1 マス動かしてもよいリバーシ。二人用。ActBa64 で作ったサンプル作品の紹介。"
lead: "石を置くかわりに、盤の石を 1 マス動かしてもよいリバーシ。二人用"
genre: "盤・カード"
featured_image: "/images/samples/moving-reversi.webp"
keywords: ["オセロ", "変則ルール", "二人用", "うごく"]
ops:
  - "空いたマスを押す: 石を置く"
  - "自分の石を押す → 隣の空きを押す: 動かす"
lines: 836
src: "MovingReversiGui.abp"
download: "/downloads/samples/moving-reversi.zip"
---

手番には、ふつうに石を置くか、自分の石を 8 方向のどれかへ 1 マス動かすかを選びます。どちらの場合も、相手の石を 1 つ以上ひっくり返さなければなりません。

盤と着手の規則は、コンソール版（`MovingReversiconsole.abp`）と同じファイルを使い回しています。
