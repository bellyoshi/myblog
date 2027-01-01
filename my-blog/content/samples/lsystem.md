---
title: "L-System"
weight: 540
description: "文字を書き換える規則から、木・シダ・雪の結晶を描く。ActBa64 で作ったサンプル作品の紹介。"
lead: "文字を書き換える規則から、木・シダ・雪の結晶を描く"
genre: "絵と図形"
featured_image: "/images/samples/lsystem.webp"
more_images: ["/images/samples/lsystem-2.webp"]
keywords: ["フラクタル", "植物", "図形"]
ops:
  - "1 2 3: 図形を選ぶ"
  - "← →: 書き換える回数（0〜6）"
lines: 600
src: "lazarus/day038_lsystem"
lazarus_day: 38
post: "/posts/lazarus-day038-pas2js-lsystem"
web_original: "/apps/day038/day038_pas2jsLSystem/"
download: "/downloads/samples/lsystem.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/lsystem.abp"
---

「F を FF に置きかえる」のような短い規則を何度もくり返すだけで、木の枝ぶりが出てきます。

書き換えと線のたどり方は `LsCore.sbp` です。規則を変えると、別の植物になります。
