---
title: "量子将棋"
weight: 220
description: "初めはどの駒も正体不明。動かすたびに正体がしぼられる将棋。二人用。ActBa64 で作ったサンプル作品の紹介。"
lead: "初めはどの駒も正体不明。動かすたびに正体がしぼられる将棋。二人用"
genre: "盤・カード"
featured_image: "/images/samples/quantum-shogi.webp"
keywords: ["駒", "二人用", "変則ルール", "りょうししょうぎ", "しょうぎ"]
ops:
  - "自分の駒を押す → 緑のマスを押す"
  - "駒台の駒を押す → 空いているマスを押す"
lines: 718
src: "lazarus/day041_quantumshogi"
lazarus_day: 41
post: "/posts/lazarus-day041-quantum-shogi"
web_original: "/apps/day041/"
download: "/downloads/samples/quantum-shogi.zip"
---

どの駒も、初めは 8 種類のどれでもありえます。動かすと、その動きができない種類が消えていきます。画面では、ありうる字を重ねて薄く描いています。上の画面では、相手の駒が 1 つ「角」に決まりました。

成り・二歩・勝ち負けの判定はありません。
