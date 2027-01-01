---
title: "大富豪"
weight: 170
description: "4 人で遊ぶトランプ。相手の 3 人はコンピューター。ActBa64 で作ったサンプル作品の紹介。"
lead: "4 人で遊ぶトランプ。相手の 3 人はコンピューター"
genre: "盤・カード"
featured_image: "/images/samples/daifugo.webp"
keywords: ["トランプ", "大貧民", "カード", "AI", "だいふごう"]
ops:
  - "カードを押して選び「出す」か「パス」"
  - "Enter: 出す・次へ ／ P: パス ／ Esc: 選び直す"
lines: 1101
src: "daifugo"
download: "/downloads/samples/daifugo.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/daifugo.abp"
---

革命、8 切り、スペ 3 返し、都落ちがあり、2 回目からはカードの交換もします。階段・しばり・反則上がりはありません。

コンピューターは、出せる組をすべて数え上げ、使うともったいない度合いが一番小さいものを選びます。ほかの人の手札はのぞきません。規則は `DfRule.sbp`、手の選び方は `DfAI.sbp` です。
