---
title: "N88-BASIC がブラウザーで動くプレイグラウンドを作った ― 行番号と CIRCLE でそのまま遊べる"
date: 2026-12-31T16:00:00+09:00
draft: false
description: "行番号つきの N88-BASIC のプログラムを、ブラウザーの中で書いてその場で動かせるページを公開した。LINE・CIRCLE・PAINT の絵も、INPUT や INKEY$ のキー入力も使える。サンプルの遊び方と、まだ動かない命令をまとめた。"
tags: ["Actba64", "N88-BASIC", "オンライン版", "ブラウザ", "BASIC"]
categories: ["技術"]
author: "ブログ管理者"
---

# N88-BASIC がブラウザーで動く

行番号を付けて書く、あの N88-BASIC のプログラムを、ブラウザーの中で動かせるページを作りました。

**[N88-BASIC プレイグラウンドを開く](/actba64/playground-n88/)**

[![円を 36 個ならべた絵](/images/n88/flower.webp)](/actba64/playground-n88/#code=10%20REM%20%E5%86%86%E3%82%9236%E5%80%8B%E3%81%AA%E3%82%89%E3%81%B9%E3%82%8B%0A20%20SCREEN%203%3ACLS%203%0A30%20FOR%20I%3D0%20TO%2035%0A40%20T%3DI%2A3.14159%2F18%0A50%20CIRCLE%28320%2BCOS%28T%29%2A120%2C240%2BSIN%28T%29%2A120%29%2C100%2CI%20MOD%207%2B1%0A60%20NEXT%20I)

ダウンロードもインストールも要りません。書いたプログラムがサーバーに送られることもありません。

## 遊び方

1. 左の欄にプログラムを書く（最初からサンプルが入っています）
2. 「実行」を押す。Ctrl + Enter でも同じです
3. 右の黒い画面に、字や絵が出る

上の絵は、この 6 行です。**[このプログラムを開く](/actba64/playground-n88/#code=10%20REM%20%E5%86%86%E3%82%9236%E5%80%8B%E3%81%AA%E3%82%89%E3%81%B9%E3%82%8B%0A20%20SCREEN%203%3ACLS%203%0A30%20FOR%20I%3D0%20TO%2035%0A40%20T%3DI%2A3.14159%2F18%0A50%20CIRCLE%28320%2BCOS%28T%29%2A120%2C240%2BSIN%28T%29%2A120%29%2C100%2CI%20MOD%207%2B1%0A60%20NEXT%20I)**

```basic
10 REM 円を36個ならべる
20 SCREEN 3:CLS 3
30 FOR I=0 TO 35
40 T=I*3.14159/18
50 CIRCLE(320+COS(T)*120,240+SIN(T)*120),100,I MOD 7+1
60 NEXT I
```

`36` 個の円を、輪の上に少しずつずらして描いています。`120` や `100` を別の数に変えて、もう一度「実行」を押してみてください。模様が変わります。

## サンプル

| サンプル | 中身 |
|---|---|
| [1-hello](/actba64/playground-n88/#1-hello) | 字を 7 色で出す |
| [2-graph](/actba64/playground-n88/#2-graph) | `LINE`・`CIRCLE`・`PAINT`・`PSET` で絵を描く |
| [3-guess](/actba64/playground-n88/#3-guess) | 数あて。`INPUT` で答える |
| [4-move](/actba64/playground-n88/#4-move) | W・A・S・D のキーで円を動かす。Q で終わり |
| [5-ball](/actba64/playground-n88/#5-ball) | はね返る玉。「停止」で止める |
| [6-data](/actba64/playground-n88/#6-data) | `DATA`・`READ`・`RESTORE` |
| [8-hanabi](/actba64/playground-n88/#8-hanabi) | 花火。くわしくは[下](#花火を上げる)で |

![2-graph を動かしたところ](/images/n88/graph.webp)

キーを使うサンプルで反応がないときは、黒い画面を 1 回押してから打ってください。

## 花火を上げる

[![夜空に開いた黄色い花火](/images/n88/hanabi.webp)](/actba64/playground-n88/#8-hanabi)

`LINE` だけで描いた花火です。**[花火を開く](/actba64/playground-n88/#8-hanabi)** から「実行」を押すと、色と形を変えながら上がり続けます。止めるときは「停止」を押します。

```basic
10 REM 花火。キーを押すと終わり
20 SCREEN 3:CLS 3:RANDOMIZE
30 LINE(0,450)-(639,479),9,BF
40 LOCATE 2,29:PRINT "HIT ANY KEY TO QUIT";
50 REM ---- 打ち上げ
60 X=130+INT(RND*380):Y=110+INT(RND*90)
70 C=INT(RND*7)+1:B=INT(RND*7)+1:K=INT(RND*3)
80 FOR Q=424 TO Y STEP -8
90 LINE(X,Q+8)-(X,Q+20),0:LINE(X,Q)-(X,Q+8),7
100 SLEEP 12
110 NEXT Q
120 LINE(X,Y-8)-(X,Y+24),0
130 REM ---- 開く。D は広がり、G は落ちた分。E,H は 1 つ前、P,O は 2 つ前
140 D=0:G=0:E=0:H=0:V=9
150 FOR T=1 TO 50
160 P=E:O=H:E=D:H=G
170 D=D+V:V=V*.94:G=T*T*.03
180 FOR I=0 TO 89
190 A=I*2.4:R=1:F=C
200 IF K>0 THEN R=SQR(1-I*I/8100)
210 IF K=2 AND I MOD 3=0 THEN R=R*.5:F=B
220 IF T>32 THEN F=F+8
230 IF T=50 THEN F=0
240 U=COS(A)*R:W=SIN(A)*R
250 LINE(X+U*P,Y+W*P+O)-(X+U*E,Y+W*E+H),0
260 LINE(X+U*E,Y+W*E+H)-(X+U*D,Y+W*D+G),F
270 NEXT I
280 SLEEP 20
290 IF INKEY$<>"" THEN END
300 NEXT T
310 GOTO 60
```

火花の 1 つずつの位置は、覚えていません。`190` 〜 `240` 行で火花の向きを決め、中心からの広がり `D` と落ちた分 `G` から、毎回計算しています。だから `DIM` の配列が無くても、90 個を動かせます。

動いて見えるのは、`250` 行で 1 つ前の線を黒く消し、`260` 行で次の線を引いているからです。

- `140` 行の `V=9` を `12` にすると、大きく開く
- `170` 行の `.03` を `.08` にすると、早く垂れる
- `280` 行の `20` を `60` にすると、ゆっくりになる

街の上に何発も重なって上がる Windows 版は、[サンプル作品集](/samples/n88-hanabi/)にあります。

## 手元のファイルを開く・保存する

「開く」で、パソコンにある `.bas` や `.abp` を読めます。ページへドラッグしても開けます。「保存」か Ctrl + S で、書いたプログラムがダウンロードのフォルダーに入ります。

文字コードは、UTF-8 と Shift_JIS のどちらでもかまいません。一度に開けるのは 1 つだけです。

## まちがえたとき

`PRINT` を `PRNT` と書くと、画面の下にこう出ます。

```
error: main.abp(2): 命令 'PRNT' が見つかりません
```

かっこの中は、`10` や `20` の行番号ではありません。**上から数えて何行目か**です。

## 当時とちがうところ

本物の N88-BASIC を動かしているのではありません。[ActBa64](/posts/actba64-playground/) が N88-BASIC の書き方を読み、JavaScript にして動かしています。だから、ちがうところがあります。

- **とても速い。** `FOR J=1 TO 1000:NEXT` のような時間かせぎは、一瞬で終わります。待たせたいときは `SLEEP 16` のように書きます（数は 1000 分の 1 秒）
- **行番号は無くてもよい。** `GOTO` の飛び先にする行だけに付けても動きます
- **画面は 640 × 480 の 1 つだけ。** 字は 80 桁 × 30 行です

## まだできないこと

- `WHILE` 〜 `WEND` と、`DIM` で作る配列は使えません。`命令 'WHILE' が見つかりません` のようなエラーになります
- 画面のいちばん下まで字を出しても、上へ送られません。31 行目からは見えなくなるので、長く続くときは `CLS 3` で消してください
- 昔の雑誌のプログラムは、使っている命令によっては直さないと動きません

## ActiveBasic 2.62 も動く

同じページで、昔の ActiveBasic（2.62）のプログラムも動きます。上の「N88-BASIC」と出ている欄で切り替えます。こちらは[別の記事](/posts/actba64-ab2-playground/)に書きました。

まずは[円の絵](/actba64/playground-n88/#code=10%20REM%20%E5%86%86%E3%82%9236%E5%80%8B%E3%81%AA%E3%82%89%E3%81%B9%E3%82%8B%0A20%20SCREEN%203%3ACLS%203%0A30%20FOR%20I%3D0%20TO%2035%0A40%20T%3DI%2A3.14159%2F18%0A50%20CIRCLE%28320%2BCOS%28T%29%2A120%2C240%2BSIN%28T%29%2A120%29%2C100%2CI%20MOD%207%2B1%0A60%20NEXT%20I)を開いて、数を 1 つ変えるところから。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
