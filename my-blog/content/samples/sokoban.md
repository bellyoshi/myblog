---
title: "倉庫番"
weight: 140
description: "箱を押してゴールへ運ぶ。あくとばちゃんが動く、全 10 面のパズル。ActBa64 で作ったサンプル作品の紹介。"
lead: "箱を押してゴールへ運ぶ。あくとばちゃんが動く、全 10 面のパズル"
genre: "パズル"
featured_image: "/images/samples/sokoban.webp"
keywords: ["箱", "そうこばん", "あくとばちゃん"]
ops:
  - "矢印キーか WASD: 人を動かす"
  - "盤を押す: 押した所の方へ 1 マス動く"
  - "Z: 1 手戻す　R: やり直す"
  - "N / P: 次の面 / 前の面"
lines: 657
src: "lazarus/day016_sokoban_gui"
lazarus_day: 16
post: "/posts/lazarus-day016-sokoban"
download: "/downloads/samples/sokoban.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/sokoban.abp&file=/actba64/playground/works/sokoban.bmp"
---

木の箱を、光る星の印（ゴール）へ全部押せばクリアです。箱は押せますが、引けません。隅に入れた箱は、もう動かせません。

右のあくとばちゃんは、押す、ぶつかる、手が詰まる、しばらく放っておく、で表情が変わります。

絵は 1 枚の BMP にまとめてあり、`BitBlt` でマスごとに切り出して並べています。人や箱は、床とゴールの上に重ねた絵を先に作ってあるので、透かして描く処理は要りません。規則は画面を使わない別のファイルに分けてあり、面を足すときは `StageMap$` に書き足します。
