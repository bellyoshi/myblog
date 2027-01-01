---
title: "落ちものパズル"
weight: 60
description: "落ちてくる 7 種類のピースを並べて、横 1 列をそろえて消す。ActBa64 で作ったサンプル作品の紹介。"
lead: "落ちてくる 7 種類のピースを並べて、横 1 列をそろえて消す"
genre: "パズル"
featured_image: "/images/samples/tetris.webp"
keywords: ["テトリス", "ブロック", "アクション", "tetris", "おちもの"]
ops:
  - "← →: 動かす ／ ↑: 回す"
  - "↓: 速く落とす ／ Space: 一気に落とす"
  - "P: 一時停止 ／ Enter: もう一度 ／ Esc: 終了"
lines: 291
src: "tetris"
download: "/downloads/samples/tetris.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/tetris.abp"
playground_note: "キーボードが要ります。"
---

`tetris.abp` の 1 ファイル、300 行足らずで全部です。ピースの形は、4 マスの位置を 8 桁の数字に並べた文字列で持っています。

裏の画面に描いてから写すので、ちらつきません。窓のゲームを初めて読む人に向いた長さです。
