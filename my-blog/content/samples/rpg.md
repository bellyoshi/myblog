---
title: "RPG「0x2Aの迷宮とバクスビーの翼」"
weight: 10
description: "あくとばちゃんが主人公の RPG。BASIC と機械語のパズルで道を開く。ActBa64 で作ったサンプル作品の紹介。"
lead: "あくとばちゃんが主人公の RPG。BASIC と機械語のパズルで道を開く"
genre: "ゲーム"
featured_image: "/images/actbarpg001.webp"
keywords: ["ロールプレイング", "あくとば", "ビット", "機械語", "アドベンチャー"]
ops:
  - "矢印キー: 歩く"
  - "Z・Enter・Space: 話す・調べる・会話を進める"
  - "Esc: パズルをやめる・終わる"
lines: 1449
src: "rpg"
post: "/posts/actba64-rpg-prototype"
download: "/downloads/actbarpg0.0.1.zip"
playground: "/actba64/playground/#7-rpg"
---

目を覚ますと、そこは書きかけの BASIC のゲームの中。あちこちバグった世界を、自分のコードで直しながら進みます。

FOR ループで橋を架けるパズルと、機械語で EAX を 42 にする扉のパズルがあります。遊べるのは第 1 章・第 2 章・エピローグの 3 場面の試作版です。

役目ごとにファイルが分かれていて、`RpgMap.sbp` が地図、`RpgMsg.sbp` が会話、`RpgPuzzle.sbp` がパズルです。
