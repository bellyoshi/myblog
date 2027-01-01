---
title: "中世の 3D RTS（試作）"
weight: 40
description: "剣士と弓兵を動かして赤の軍と戦う、3D のリアルタイム戦略ゲーム。ActBa64 で作ったサンプル作品の紹介。"
lead: "剣士と弓兵を動かして赤の軍と戦う、3D のリアルタイム戦略ゲーム"
genre: "ゲーム"
featured_image: "/images/samples/rts.webp"
keywords: ["戦略", "シミュレーション", "DirectX", "リアルタイム", "3D", "ちゅうせい"]
ops:
  - "左クリック・ドラッグ: 兵士を選ぶ（Shift で追加）"
  - "右クリック: 歩かせる・敵を攻める・農夫に採集させる"
  - "Ctrl+A: 全員を選ぶ"
  - "R: やり直す ／ Esc: 終わる"
lines: 2446
src: "rts"
download: "/downloads/samples/rts.zip"
---

青 10 人と赤 10 人の兵士に、木や食料を集める農夫が 1 人ずつ。始まって 8 秒ほどで赤の軍が進軍してきます。

赤の指揮は `RtsAI.sbp`、兵士一人ひとりの戦い方は `RtsCombat.sbp`、道の探し方は `RtsPath.sbp`、兵士や城の立体は `RtsMesh.sbp` にあります。DirectX で 3D のゲームを組み立てる見本です。
