---
title: "ActBa64 でつくる「うさぎと亀のレース」DirectX 版"
date: 2026-12-18T12:47:00+09:00
draft: false
featured_image: "/images/kamerace/kamerace_booster.png"
description: "亀でもわかる ActBa64 初心者講座の卒業課題「うさぎと亀のレース」を、ActBa64 の DirectX 11 ライブラリで絵の動くゲームにしました。あくとばちゃんの実況つき。昼寝するうさぎ、ブースターに火がつく亀。ソースと exe をダウンロードできます。"
tags: ["Actba64", "ActiveBasic", "DirectX", "ゲーム", "うさぎと亀", "亀講座"]
categories: ["技術"]
author: "ブログ管理者"
---

# ActBa64 でつくる「うさぎと亀のレース」DirectX 版

[亀でもわかる ActBa64 初心者講座](/kame/)の最後で、ロクヨンは「うさぎと亀のレース」を作って卒業しました。コンソールに「亀」と「兎」の字が並んで走る、あのレースです。

今回はそれを、ActBa64 の DirectX 11 ライブラリで**絵の動くゲーム**にしてみました。

![うさぎと亀のレース スタート画面](/images/kamerace/kamerace_start.png)

## ダウンロード

- [kamerace.zip](/downloads/kamerace.zip)（ソース・exe・絵）

zip を展開して `kamerace.exe` を起動します。絵は `img` フォルダーから読むので、exe と `img` フォルダーは同じ場所に置いたままにしてください。

| キー | はたらき |
|------|----------|
| スペース | スタート／もう一度 |
| Esc | おわり |

## レースの決まり

決まりは亀講座の卒業回とまったく同じです。

- 1 コマは 0.05 秒。コースは 60 マス
- **うさぎ**は 3 コマに 1 マス。4 割（24 マス）より先へ行ったら、1 回だけ昼寝する。亀がゴールの 8 マス手前に来るまで目をさまさない
- **亀**は 10 コマに 1 マス。半分（30 マス）より先へ行ったら、1 回だけ BASIC のノズルに火がつく。ブースター中は 20 コマのあいだ、1 コマに 1 マス

コースには「40% 昼寝エリア」と「50% ブースター」の目じるしを入れました。うさぎが寝ると、あくとばちゃんがあわてます。

![うさぎが昼寝しちゃった](/images/kamerace/kamerace_hirune.png)

亀が半分を越えると、いつブースターに火がつくか分かりません。

![亀がブースター点火](/images/kamerace/kamerace_booster.png)

ブースターでうさぎを抜くと、実況が「亀がうさぎを抜いた！」に変わります。でも、そこで目をさましたうさぎが追ってきて……。

![亀がうさぎを抜いた](/images/kamerace/kamerace_nuita.png)

この回は、ゴールの手前でうさぎに抜き返されました。亀は 56 マス。あと 4 マスでした。

![ゴール うさぎの勝ち](/images/kamerace/kamerace_goal.png)

昼寝とブースターがいつ起きるかは `Rnd` で決めているので、毎回ちがうレースになります。うさぎがなかなか寝ない日は、亀はやっぱり勝てません。お話どおりにはいかないのが、このゲームのいいところです。

## 中身はコンソール版と同じ

レースを 1 コマ進める `StepRace` は、亀講座のコンソール版で `Do ～ Loop` の中に書いたものを、ほとんどそのまま Sub にしただけです。

```vb
' 1 コマ進める（コンソール版の Do ～ Loop の中身）
Sub StepRace()
	Dim maeNoKame As Long, maeNoUsagi As Long
	maeNoKame = kame : maeNoUsagi = usagi
	koma = koma + 1
	If mezame > 0 Then mezame = mezame - 1
	If nuita > 0 Then nuita = nuita - 1
	' 亀を進める
	If booster > 0 Then
		kame = kame + 1
		booster = booster - 1
	Else
		If koma Mod 10 = 0 Then kame = kame + 1
		If kame >= GOAL / 2 And tsukatta = 0 Then
			If Rnd() < 0.02 Then
				booster = 20     ' ブースター点火！
				tsukatta = 1
			End If
		End If
	End If
	' うさぎを進める
	If hirune = 1 Then
		If kame >= GOAL - 8 Then
			hirune = 0    ' 亀に気づいて目をさます
			mezame = 20
		End If
	Else
		If koma Mod 3 = 0 Then usagi = usagi + 1
		If usagi >= GOAL * 4 / 10 And neta = 0 Then
			If Rnd() < 0.018 Then
				hirune = 1     ' 昼寝
				neta = 1
			End If
		End If
	End If
	' 亀がうさぎを抜いた？
	If maeNoKame <= maeNoUsagi And kame > usagi Then nuita = 60
	If kame >= GOAL Or usagi >= GOAL Then phase = 2
End Sub
```

足したのは、目をさましたあと驚いた顔を出す `mezame` と、抜いたときの実況を出す `nuita` の 2 つの「残りコマ」の箱だけです。0 と 1 の箱を「しるし」に使うやり方も、亀講座で覚えたとおりです。

## 残念ながら、亀講座を終えただけでは作れません

ここまで読んで「ロクヨンもこれを作れるの？」と思った人へ。残念ながら、**亀講座を終えただけでは、このゲームは作れません。**

亀講座で覚えたのは、`Print`・変数・`If`・`For`・`Do`・`Rnd`・`Locate` までです。このゲームには、そのほかに次のものが要ります。

| 要るもの | どこで覚える？ |
|----------|----------------|
| `Sub` と `Function` で処理を分ける（`StepRace`・`DrawUsagi` など） | [ActBa64 基本講座](/basic/) |
| DirectX のプロジェクトを作る、毎フレーム描くメインループ | [DirectX講座](/directx/) Vol2 |
| 文字を出す（`dx_DrawText`） | [DirectX講座](/directx/) Vol3 |
| 色のついた四角形（コースやパネル） | [DirectX講座](/directx/) Vol4 |
| BMP を貼る（`CImage2D.SetTexture`）、マゼンタを透明にする | [DirectX講座](/directx/) Vol5 |
| 半透明の帯やパネル（`D3DCOLOR_ARGB`） | [DirectX講座](/directx/) Vol6 |
| キーを読む（`dx_KeyDown`）、押した瞬間だけ見る | [DirectX講座](/directx/) Vol8 |

それから、コンソール版では `Sleep(50)` で 0.05 秒待っていましたが、DirectX 版では画面を 1 秒に 60 回くらい描き直すので、`Sleep` で止めるわけにはいきません。`GetTickCount` で時間をはかって、0.05 秒たつごとに `StepRace` を呼ぶようにしています。

```vb
	' 0.05 秒たつごとに 1 コマ進める（画面の更新は 1 秒に 60 回くらい）
	If phase = 1 Then
		now = GetTickCount()
		While now - lastTick >= KOMA_MS And phase = 1
			lastTick = lastTick + KOMA_MS
			StepRace()
		Wend
	End If
```

「レースの決まり」と「画面に描くこと」を分けておけば、決まりのほうはコンソール版のまま使える。ここがこのゲームでいちばん伝えたいところです。

亀講座を終えた人は、[基本講座](/basic/)で Sub と配列を覚えて、[DirectX講座](/directx/)で絵を出せるようになったら、zip のソースを開いてみてください。ロクヨンも、のろいけど、いつかここまで来られるはずです。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。ActBa64 も ActiveBasic を使って作られています。キャラクター: あくとばちゃん、ロクヨン
