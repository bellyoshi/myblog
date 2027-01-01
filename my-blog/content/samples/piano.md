---
title: "音階ジェネレーター"
weight: 530
description: "鍵盤を押すと、ド〜シの音が鳴る小さなピアノ。ActBa64 で作ったサンプル作品の紹介。"
lead: "鍵盤を押すと、ド〜シの音が鳴る小さなピアノ"
genre: "音"
featured_image: "/images/samples/piano.webp"
keywords: ["ピアノ", "楽器", "音楽", "WAV", "おんかい"]
ops:
  - "鍵盤を押す: 音が鳴る"
lines: 440
src: "lazarus/day042_piano"
lazarus_day: 42
post: "/posts/lazarus-day042-pas2js-piano"
web_original: "/apps/day042/"
download: "/downloads/samples/piano.zip"
playground: "/actba64/playground/#src=/actba64/playground/works/piano.abp"
---

音は、起動するときに計算で作ります。続けて押すと、前の音は止まって次の音になります。

音の高さと波の計算は `PianoCore.sbp` です。
