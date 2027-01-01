---
title: "将棋"
weight: 210
description: "一つのマウスを二人で使って指す将棋。持ち駒も成りもある。ActBa64 で作ったサンプル作品の紹介。"
lead: "一つのマウスを二人で使って指す将棋。持ち駒も成りもある"
genre: "盤・カード"
featured_image: "/images/samples/shogi.webp"
keywords: ["駒", "二人用", "ボードゲーム", "しょうぎ"]
ops:
  - "自分の駒を押す → 行き先を押す"
  - "持ち駒を押す → 打つマスを押す"
lines: 697
src: "shogi"
download: "/downloads/samples/shogi.zip"
---

敵陣に入る・出るときは、成るかどうかを聞きます。王手と詰みの判定はしません。

盤と規則の `ShogiUnit.sbp`、絵の `ShogiDraw.sbp`、窓の `Form1.abp` に分かれた、フォームを使うプログラムの手本です。
