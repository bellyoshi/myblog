---
title: "DirectX 11: 頂点の色"
weight: 600
description: "3 つの角に赤・緑・青を付けて、間をなめらかに塗る。ActBa64 で作ったサンプル作品の紹介。"
lead: "3 つの角に赤・緑・青を付けて、間をなめらかに塗る"
genre: "絵と図形"
featured_image: "/images/samples/dxvertexcolor.webp"
keywords: ["DirectX", "3D", "グラデーション", "シェーダー"]
ops:
  - "操作はありません"
lines: 199
src: "dxvertexcolor"
download: "/downloads/samples/dxvertexcolor.zip"
bugs:
  - text: "DirectX 11 の標準ヘッダーのまちがいで、初期化が `CreateRenderTargetView failed.` で止まっていました。別の命令を呼んでいたためです。DirectX 11 の 5 つの見本が、どれも動きませんでした。"
    fixed: "0.1.5"
---

角ごとに色を渡すと、間の色は DirectX が混ぜてくれます。「三角形」に色のデータを足したものです。

色を決めるのは、`triangle.hlsl` という小さなプログラム（シェーダー）です。
