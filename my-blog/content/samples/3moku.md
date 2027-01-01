---
title: "3 目並べ"
weight: 230
description: "先手か後手かと、相手の強さを 3 段階から選べる 3 目並べ。ActBa64 で作ったサンプル作品の紹介。"
lead: "先手か後手かと、相手の強さを 3 段階から選べる 3 目並べ"
genre: "盤・カード"
featured_image: "/images/samples/3moku.webp"
keywords: ["まるばつ", "○×", "AI", "さんもくならべ"]
ops:
  - "ゲーム開始 → 空いているマスを押す"
lines: 368
src: "lazarus/day014_3moku"
lazarus_day: 14
post: "/posts/lazarus-day014-3moku-complete"
download: "/downloads/samples/3moku.zip"
---

強さは、でたらめに置く Level 1、並ぶのを止める Level 2、勝てるときは勝つ Level 3 です。

3 つの違いは `AIUnit.sbp` を読めばわかります。AI の入口にちょうどよい小ささです。
