---
title: "DirectX 11: 立方体"
weight: 620
description: "8 つの角に色を付けた立方体を、斜めから見る。ActBa64 で作ったサンプル作品の紹介。"
lead: "8 つの角に色を付けた立方体を、斜めから見る"
genre: "絵と図形"
featured_image: "/images/samples/dxcube.webp"
keywords: ["DirectX", "3D", "立体", "りっぽうたい"]
ops:
  - "操作はありません"
lines: 300
src: "dxcube"
download: "/downloads/samples/dxcube.zip"
bugs:
  - text: "DirectX 11 の標準ヘッダーのまちがいで、初期化が `CreateRenderTargetView failed.` で止まっていました。別の命令を呼んでいたためです。DirectX 11 の 5 つの見本が、どれも動きませんでした。"
    fixed: "0.1.5"
---

三角形を組み合わせて、立体を作ります。8 つの角のデータを番号で使い回すのが、ここでの新しいところです。
