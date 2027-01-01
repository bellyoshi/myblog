---
title: "月間カレンダー（月齢とメモ）"
weight: 370
description: "日ごとの月の形が見えて、メモも残せるカレンダー。ActBa64 で作ったサンプル作品の紹介。"
lead: "日ごとの月の形が見えて、メモも残せるカレンダー"
genre: "道具"
featured_image: "/images/samples/moon-calendar.webp"
keywords: ["暦", "月", "天文", "日記", "げっかん", "げつれい"]
ops:
  - "日付を押す・矢印キー: 日を選ぶ"
  - "前月・次月: 月を変える"
lines: 587
src: "lazarus/day008_MoonCalendar"
lazarus_day: 8
post: "/posts/lazarus-day008-moon-calendar"
download: "/downloads/samples/moon-calendar.zip"
---

薄い黄色が今日、薄い青が新月と満月のころです。メモは書いて 2 秒たつと、自動で保存されます。

月齢は、新月の時刻を天文の式で求めて数えています。もとの Lazarus 版より正確になりました。計算は `MoonAge.sbp` です。
