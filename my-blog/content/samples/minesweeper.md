---
title: "マインスイーパー"
weight: 80
description: "8×8 のマスから、10 個の地雷をよけて全部開く。ActBa64 で作ったサンプル作品の紹介。"
lead: "8×8 のマスから、10 個の地雷をよけて全部開く"
genre: "パズル"
featured_image: "/images/samples/minesweeper.webp"
keywords: ["地雷", "爆弾"]
ops:
  - "左クリック: 開く"
  - "右クリック: 旗を立てる・外す"
lines: 403
src: "lazarus/day007_minesweeper"
lazarus_day: 7
post: "/posts/lazarus-day007-minesweeper"
download: "/downloads/samples/minesweeper.zip"
---

1 手目とそのまわりには地雷がありません。地雷でないマスをすべて開けばクリアです。

規則は `MineUnit.sbp` に、画面は本体のファイルに分けてあります。
