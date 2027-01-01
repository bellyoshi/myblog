---
title: "Markdown エディタ"
weight: 290
description: "左に Markdown を書くと、右に整えた形がすぐ出る。ActBa64 で作ったサンプル作品の紹介。"
lead: "左に Markdown を書くと、右に整えた形がすぐ出る"
genre: "エディター"
featured_image: "/images/samples/markdown-editor.webp"
keywords: ["文章", "プレビュー", "マークダウン"]
ops:
  - "左の欄に書く"
  - "右のリンクを押す: ブラウザーで開く"
lines: 894
src: "lazarus/day031_markdown"
lazarus_day: 31
post: "/posts/lazarus-day031-pas2js-markdown"
web_original: "/apps/day031/editor.html"
download: "/downloads/samples/markdown-editor.zip"
---

使えるのは、見出し（# と ##）、箇条書き、線、強調、リンクです。書いたものは保存しません。

1 行を読み取る `MdCore.sbp` は画面に触らないので、文章を読み解く処理の見本として読めます。
