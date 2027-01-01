---
title: "Pascal 予約語タイピング"
weight: 160
description: "左から右へ流れる Pascal の予約語を打って消す。ActBa64 で作ったサンプル作品の紹介。"
lead: "左から右へ流れる Pascal の予約語を打って消す"
genre: "ゲーム"
featured_image: "/images/samples/typing-game.webp"
keywords: ["キーボード", "練習"]
ops:
  - "単語を打って Enter: 合っていれば消える"
  - "Backspace: 1 字消す"
lines: 506
src: "lazarus/day039_typing"
lazarus_day: 39
post: "/posts/lazarus-day039-pas2js-typing-game"
web_original: "/apps/day039/"
download: "/downloads/samples/typing-game.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/typing-game.abp"
playground_note: "キーボードが要ります。"
---

消した単語の字の数だけ、点が入ります。

単語は `keywords.txt` から読むので、コンパイルし直さずに入れ替えられます。BASIC の命令に変えて遊ぶのもよいでしょう。
