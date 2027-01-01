---
title: "簡易インタープリタ"
weight: 490
description: "PRINT・代入・IF・WHILE だけの小さな BASIC が、窓の中で動く。ActBa64 で作ったサンプル作品の紹介。"
lead: "PRINT・代入・IF・WHILE だけの小さな BASIC が、窓の中で動く"
genre: "道具"
featured_image: "/images/samples/mini-interpreter.webp"
keywords: ["言語処理系", "BASIC", "構文解析", "インタプリタ"]
ops:
  - "上の欄に書いて Run: 動かす"
  - "Stop: 止める"
lines: 913
src: "lazarus/day034_interpreter"
lazarus_day: 34
post: "/posts/lazarus-day034-pas2js-simple-interpreter"
web_original: "/apps/day034/"
download: "/downloads/samples/mini-interpreter.zip"
---

BASIC で書いた BASIC です。誤りは、行の番号を付けて知らせます。

1 文ずつ動かしては戻る作りなので、終わらない WHILE を書いても窓は固まらず、止められます。中身は `InterCore.sbp` です。
