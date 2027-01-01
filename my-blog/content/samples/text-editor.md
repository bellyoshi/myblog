---
title: "シンプルテキストエディター"
weight: 280
description: "UTF-8 と Shift_JIS を読み分ける、小さなメモ帳。ActBa64 で作ったサンプル作品の紹介。"
lead: "UTF-8 と Shift_JIS を読み分ける、小さなメモ帳"
genre: "エディター"
featured_image: "/images/samples/text-editor.webp"
keywords: ["メモ帳", "文字コード"]
ops:
  - "Ctrl+N: 新規 ／ Ctrl+O: 開く"
  - "Ctrl+S: 保存 ／ Ctrl+A: 全部を選ぶ"
lines: 390
src: "lazarus/day010_texteditor"
lazarus_day: 10
post: "/posts/lazarus-day010-simple-editor"
download: "/downloads/samples/text-editor.zip"
---

開いたファイルは、同じ文字コードと改行で保存します。変えて保存していないと題に * が付き、閉じるときに保存するかを聞きます。

文字コードを見分けて読み書きする部分は `TextFile.sbp` です。
