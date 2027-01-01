---
title: "六角マップの戦略ゲーム"
weight: 30
description: "青軍を率いてコンピューターの赤軍と戦う。街を取り、部隊を作り、首都をねらう。ActBa64 で作ったサンプル作品の紹介。"
lead: "青軍を率いてコンピューターの赤軍と戦う。街を取り、部隊を作り、首都をねらう"
genre: "ゲーム"
featured_image: "/images/hexwar/select.webp"
more_images: ["/images/hexwar/attack.webp"]
keywords: ["戦略", "シミュレーション", "ヘックス", "AI", "hexwar", "ろっかく", "せんりゃく"]
ops:
  - "青い部隊を押す: 行けるマスが明るくなる"
  - "赤い枠の敵を押す: 攻撃"
  - "空いている工場・首都を押す: 部隊を作る"
lines: 1461
src: "hexwar"
post: "/posts/actba64-hexwar"
download: "/downloads/hexwar.zip"
---

戦闘に乱数を使わないので、攻撃の見積もりがそのまま結果になります。兵種は歩兵・装甲車・砲兵・戦車の 4 つです。

六角マスの隣と距離の求め方、行ける範囲の広げ方、点数で手を選ぶ AI が、それぞれ短いファイルにまとまっています。
