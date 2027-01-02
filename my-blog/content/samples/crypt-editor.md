---
title: "暗号化テキストエディタ"
weight: 310
description: "文章を、パスワードで暗号化して保存するメモ帳。ActBa64 で作ったサンプル作品の紹介。"
lead: "文章を、パスワードで暗号化して保存するメモ帳"
genre: "エディター"
featured_image: "/images/samples/crypt-editor.webp"
keywords: ["暗号", "AES", "セキュリティ", "パスワード", "あんごうか"]
ops:
  - "保存: パスワードを入れて暗号化"
  - "開く: パスワードを入れて元に戻す"
lines: 447
src: "lazarus/day017_CryptEditor"
lazarus_day: 17
post: "/posts/lazarus-day017-crypt-editor"
download: "/downloads/samples/crypt-editor.zip"
bugs:
  - text: "`String$(n, s)` が、`n` が大きいととても遅くなります。長さが 2 倍になると、時間は約 4 倍です。長い文章を暗号にするテストで見つかりました。"
---

AES-256 と SHA-256 を、Windows の暗号の部品（bcrypt.dll）から呼んでいます。

学習用です。同じ文とパスワードからはいつも同じファイルができる形式なので、大事な秘密には向きません。元のアプリのファイルを読めるように、形式をそろえています。
