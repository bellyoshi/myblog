---
title: "Zip 圧縮ツール"
weight: 450
description: "フォルダーを選ぶと、まるごと zip にまとめる。ActBa64 で作ったサンプル作品の紹介。"
lead: "フォルダーを選ぶと、まるごと zip にまとめる"
genre: "道具"
featured_image: "/images/samples/create-zip.webp"
keywords: ["圧縮", "zip", "Deflate", "バックアップ"]
ops:
  - "圧縮フォルダと保存先を選んで「Zipに圧縮」"
lines: 957
src: "lazarus/day009_CreateZip"
lazarus_day: 9
post: "/posts/lazarus-day009-create-zip"
download: "/downloads/samples/create-zip.zip"
---

`.exe` や `.bat` などの動くファイルは、入れないようになっています。

圧縮の計算（Deflate）も自分で書いています。zip の中身を知りたい人は `Deflate.sbp` と `ZipWrite.sbp` を読んでみてください。
