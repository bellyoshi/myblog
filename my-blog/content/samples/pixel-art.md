---
title: "ピクセルアート"
weight: 260
description: "16×16 のマスに色を置いて絵を描き、PNG で書き出す。ActBa64 で作ったサンプル作品の紹介。"
lead: "16×16 のマスに色を置いて絵を描き、PNG で書き出す"
genre: "エディター"
featured_image: "/images/samples/pixel-art.webp"
keywords: ["ドット絵", "画像", "PNG", "お絵かき"]
ops:
  - "マスを押す: 今の色を置く"
  - "右の四角と帯: 色を選ぶ"
  - "保存 (PNG): 書き出す"
lines: 679
src: "lazarus/day044_pixel"
lazarus_day: 44
post: "/posts/lazarus-day044-pas2js-pixel-editor"
web_original: "/apps/day044/"
download: "/downloads/samples/pixel-art.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/pixel-art.abp"
playground_note: "絵と PNG はブラウザーの中に残ります。PNG をファイルとして取り出すことはできません。"
---

絵は描くたびに保存され、次に開くと戻ります。上の画面の亀も、このプログラムで描きました。

色の計算と、PNG を自分で書き出す処理が `PixCore.sbp` にあります。
