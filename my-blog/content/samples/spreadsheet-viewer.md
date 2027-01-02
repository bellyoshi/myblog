---
title: "スプレッドシートビューワー"
weight: 350
description: "Excel が無くても、.xlsx の表を開いて見られる。ActBa64 で作ったサンプル作品の紹介。"
lead: "Excel が無くても、.xlsx の表を開いて見られる"
genre: "ビューアー"
featured_image: "/images/samples/spreadsheet-viewer.webp"
keywords: ["Excel", "エクセル", "xlsx", "表計算", "zip"]
ops:
  - "ファイル → 読み込み: .xlsx を開く"
  - "矢印・PageUp・PageDown・Home・End: 動く"
lines: 2216
src: "lazarus/day022_speread"
lazarus_day: 22
post: "/posts/lazarus-day022-spreadsheet-viewer"
download: "/downloads/samples/spreadsheet-viewer.zip"
bugs:
  - text: "`As **Byte`（ポインターのポインター）が構文エラーになりました。ActiveBasic 4.24 では使える書き方です。この作品では `*VoidPtr` で代わりをしています。"
    fixed: "0.4.2"
---

罫線・塗り・まとめたセルも出ます。書き換えはできず、数式は計算しないで、保存されている答えを見せます。

`.xlsx` の正体は、XML を zip で固めたものです。zip の展開（`Unzip.sbp`）も XML の読み取り（`XmlRead.sbp`）も自分で書いていて、Lazarus から移した中ではいちばん大きい作品です。
