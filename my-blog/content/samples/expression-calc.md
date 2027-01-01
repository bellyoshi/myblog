---
title: "数式の計算機"
weight: 420
description: "「(10 + 5) * 2」のような式を、そのまま打って計算する。ActBa64 で作ったサンプル作品の紹介。"
lead: "「(10 + 5) * 2」のような式を、そのまま打って計算する"
genre: "道具"
featured_image: "/images/samples/expression-calc.webp"
keywords: ["計算", "構文解析", "数式", "電卓", "すうしき", "けいさんき"]
ops:
  - "式を打って Enter か「計算」"
lines: 620
src: "lazarus/day030_calc"
lazarus_day: 30
post: "/posts/lazarus-day030-pas2js-calculator"
web_original: "/apps/day030/calculator.html"
download: "/downloads/samples/expression-calc.zip"
---

かけ算とわり算を先に計算し、かっこも使えます。

式を読み解く `CalcCore.sbp` は、コンパイラーの入口と同じ仕組みです。[コンパイラ講座](/compiler/)の前に読むとちょうどよい大きさです。
