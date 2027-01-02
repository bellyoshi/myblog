---
title: "自作ブラウザー"
weight: 320
description: "HTML・CSS・JavaScript を自分で読んで、画面に描くブラウザー。ActBa64 で作ったサンプル作品の紹介。"
lead: "HTML・CSS・JavaScript を自分で読んで、画面に描くブラウザー"
genre: "ビューアー"
featured_image: "/images/actba64_browser.webp"
keywords: ["HTML", "CSS", "JavaScript", "インターネット", "Web", "じさく"]
ops:
  - "アドレス欄に URL を入れて Enter"
lines: 30281
src: "browser"
play: "/browser/"
play_label: "自作ブラウザーのトップページ"
post: "/posts/actba64-browser-v010"
download: "/downloads/actba64browser0.1.0.zip"
bugs:
  - text: "480 個くらいより大きい文字列の配列をループで埋めると、止まったようになりました。文字列の回収に、とても時間がかかっていたためです。大きいページを読んだときに見つかりました。"
    fixed: "0.3.3"
  - text: "引数の無い関数が自分を呼ぶと（`Function F()` の中の `F()`）、呼び出しにならず、戻り値の変数を読むだけでした。JavaScript の構文を読む所で当たりました。"
    fixed: "0.4.0"
  - text: "`Int` と `Fix` が、2^31 以上の大きな数で正しくない答えを返します。JavaScript の数を整数にする所で当たりました。"
  - text: "`String$` で長い文字列を作ると、とても時間がかかります（10 万文字で 8.7 秒）。大きなファイルを文字列で持とうとして当たりました。"
---

URL を分けるところから、HTTP、HTML、CSS、レイアウト、JavaScript まで、全部 ActBa64 で書いています。ほかのブラウザーの部品は使っていません。

ふだん使いのブラウザーを目指すものではなく、ActBa64 でどこまで大きなプログラムが書けるかを試す、実験場です。

1 つの段が 1 つのファイルで、段ごとにテストがあります。
