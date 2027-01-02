---
title: "DirectX 11: 三角形"
weight: 590
description: "DirectX 11 で、赤い三角形を 1 つ描く。ActBa64 で作ったサンプル作品の紹介。"
lead: "DirectX 11 で、赤い三角形を 1 つ描く"
genre: "絵と図形"
featured_image: "/images/samples/dxsample.webp"
keywords: ["DirectX", "3D", "入門", "Direct3D", "さんかくけい"]
ops:
  - "操作はありません"
lines: 175
src: "dxsample"
download: "/downloads/samples/dxsample.zip"
bugs:
  - text: "DirectX 11 の標準ヘッダーのまちがいで、初期化が `CreateRenderTargetView failed.` で止まっていました。別の命令を呼んでいたためです。DirectX 11 の 5 つの見本が、どれも動きませんでした。"
    fixed: "0.1.5"
---

3D の画面の「Hello World」です。画面の用意から、三角形を 1 つ出して片づけるまでが入っています。

続きは「頂点の色」「動く三角形」「立方体」の順に進めます。1 歩ずつ学ぶなら [DirectX プログラミング講座](/directx/)をどうぞ。
