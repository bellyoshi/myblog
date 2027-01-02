---
title: "DirectX 11: 動く立方体"
weight: 630
description: "面ごとに色の違う立方体を、キーで動かして回す。ActBa64 で作ったサンプル作品の紹介。"
lead: "面ごとに色の違う立方体を、キーで動かして回す"
genre: "絵と図形"
featured_image: "/images/samples/dxcube2.webp"
keywords: ["DirectX", "3D", "回転", "立体", "りっぽうたい"]
ops:
  - "矢印キー: 動かす"
  - "Q・E: Y 軸で回す ／ A・D: X 軸で回す"
  - "+・-: 大きさ ／ R: 元に戻す"
lines: 391
src: "dxcube2"
download: "/downloads/samples/dxcube2.zip"
bugs:
  - text: "DirectX 11 の標準ヘッダーのまちがいで、初期化が `CreateRenderTargetView failed.` で止まっていました。別の命令を呼んでいたためです。DirectX 11 の 5 つの見本が、どれも動きませんでした。"
    fixed: "0.1.5"
---

「動く三角形」と「立方体」を合わせたものです。いろいろな向きから見て、立体に見える仕組みを確かめられます。
