---
title: "チェス"
weight: 200
description: "白を持って、コンピューターの黒と指すチェス。ActBa64 で作ったサンプル作品の紹介。"
lead: "白を持って、コンピューターの黒と指すチェス"
genre: "盤・カード"
featured_image: "/images/samples/chess.webp"
keywords: ["駒", "AI", "ボードゲーム"]
ops:
  - "自分の駒を押す → 行き先を押す"
lines: 515
src: "lazarus/day005_chess"
lazarus_day: 5
post: "/posts/lazarus-day005-chess"
download: "/downloads/samples/chess.zip"
---

コンピューターは 1 手だけ先を見て、駒の値の差がいちばん良くなる手を選びます。

ポーンの昇格・アンパッサン・引き分けの判定はありません。規則は `ChessUnit.sbp`、手の選び方は `ChessAI.sbp` です。
