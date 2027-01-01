---
title: "バイナリエディタ"
weight: 300
description: "ファイルを 16 進と文字で見て、1 バイトずつ書き換える。ActBa64 で作ったサンプル作品の紹介。"
lead: "ファイルを 16 進と文字で見て、1 バイトずつ書き換える"
genre: "エディター"
featured_image: "/images/samples/binedit.webp"
keywords: ["16進", "hex", "ダンプ", "exe"]
ops:
  - "0-9 A-F: 書き換え ／ Tab: 16 進と文字の切り替え"
  - "Insert: 上書きと挿入"
  - "Ctrl+F: 探す ／ Ctrl+G: 番地へ移動 ／ Ctrl+Z: 元に戻す"
lines: 949
src: "binedit"
download: "/downloads/samples/binedit.zip"
---

ファイルは窓へ引いてきても開けます。全体をメモリーに読むので、64 MB までです。

上の画面は、自分自身の exe の初めの 400 バイトを打ち込んだところです。[機械語講座](/asm/)と合わせて、exe の中をのぞくのに使えます。
