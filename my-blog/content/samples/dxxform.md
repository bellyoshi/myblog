---
title: "DirectX 11: 動く三角形"
weight: 610
description: "三角形を、キーで動かし、回し、大きくする。ActBa64 で作ったサンプル作品の紹介。"
lead: "三角形を、キーで動かし、回し、大きくする"
genre: "絵と図形"
featured_image: "/images/samples/dxxform.webp"
keywords: ["DirectX", "3D", "行列", "変換", "さんかくけい"]
ops:
  - "矢印キー: 動かす"
  - "Q・E: 回す ／ +・-: 大きさ"
  - "R: 元に戻す ／ Esc: 終了"
lines: 358
src: "dxxform"
download: "/downloads/samples/dxxform.zip"
bugs:
  - text: "DirectX 11 の標準ヘッダーのまちがいで、初期化が `CreateRenderTargetView failed.` で止まっていました。別の命令を呼んでいたためです。DirectX 11 の 5 つの見本が、どれも動きませんでした。"
    fixed: "0.1.5"
---

動き・回転・大きさを、行列という計算でまとめて図形に掛けます。3D のゲームで物を動かすときの土台です。
