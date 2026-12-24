---
title: "ActBa64 で仮想リストビューに何も出なかった話（LVN_GETDISPINFO と LVN_GETDISPINFOW、WM_NOTIFYFORMAT と NFR_ANSI）"
date: 2026-12-18T23:00:00+09:00
draft: false
featured_image: "/images/notify-after.webp"
description: "ActiveBasic 4.24 で動く仮想リストビューのサンプルが、ActBa64 では空のまま。原因は、ActBa64 の窓が Unicode なのでリストビューの通知が W 版（LVN_GETDISPINFOW）で来ること。WM_NOTIFYFORMAT と NFR_ANSI のしくみ、日本語まで出す方法、新しいコンパイルオプション -notifyansi。サンプルのダウンロード付き。"
tags: ["Actba64", "ActiveBasic", "リストビュー", "Unicode", "WM_NOTIFY"]
categories: ["技術"]
author: "ブログ管理者"
---

# 仮想リストビューに何も出ない

ActiveBasic 4.24 で書いた **仮想リストビュー**（`LVS_OWNERDATA`）のサンプル `win1` を ActBa64 でビルドしたら、見出しと罫線だけが出て、中身が空になりました。

![左が AB4.24、中が ActBa64 の 32 ビット、右が ActBa64 の 64 ビット](/images/notify-before.webp)

元にしたサンプルは、marm.nakamura (nakami) さんのブログ「すべてをカスタマイズせよ」の記事 **[ActiveBasicで仮想リストビューを作ってみた](https://jnsmith.blog.fc2.com/blog-entry-43.html)**（2008-04-30）のものです。RAD ツールで作ったプロジェクトの `MainWnd.sbp` に、記事のコードを入れて `win1` としました。わかりやすいサンプルを公開してくださっている nakami さんに感謝します。

左が ActiveBasic 4.24 で作った exe です。「data0:2」「data0:3」…と出ています。中と右は ActBa64 で作った exe（32 ビットと 64 ビット）で、どちらも空です。

## ダウンロード

- **元のソース:** 元の記事 [ActiveBasicで仮想リストビューを作ってみた](https://jnsmith.blog.fc2.com/blog-entry-43.html) に載っています。AB4.24 では正しく「data0:番号」が出ます。ActBa64 で空になるのは、ActBa64 の側の違いのためです。
- **ActBa64 でも動くようにしたソース一式: [win1-listview-fixed.zip](/downloads/win1-listview-fixed.zip)**（約 41 KB）
  - この記事で W 版の通知への答えを足したソースと、ActBa64 で 32 ビットに訳した `win1.exe` です。ActiveBasic 4.24 でも ActBa64 でもビルドでき、どちらでも日本語が出ます。
  - 中身: `win1.pj`・`win1.abp`・`win1.idx`・`win1.wnd`・`Callback.wbp`・`MakeWindow.wbp`・`MainWnd.sbp`・`README.txt`。ソースの文字コードは Shift-JIS です。

## 仮想リストビューのしくみ

仮想リストビューは、文字列を自分では持っていません。画面に出す行が来るたびに、親の窓へ `WM_NOTIFY` で「この行の文字をください」と尋ねます。この通知が `LVN_GETDISPINFO` です。

`win1` の `MainWnd.sbp` は、もともと次のように答えていました。

```
Select Case pDispInfo->hdr.code
    Case LVN_GETDISPINFO
        lstrcpy(pDispInfo->item.pszText, Data0[pDispInfo->item.iItem])
End Select
```

## 何が来ているか見てみる

`WM_NOTIFY` が来るたびに `hdr.code` を `OutputDebugString` で出すようにして、ActBa64 版を動かしました。

```
code=-177 sub=0 mask=19 item=2 max=260 eq=0
code=-177 sub=0 mask=19 item=3 max=260 eq=0
...
```

来ていたのは **-177** でした。ソースが待っている `LVN_GETDISPINFO` は `LVN_FIRST-50` = **-150** です。-177 は `LVN_FIRST-77` で、**Unicode 版の `LVN_GETDISPINFOW`** です。待っている番号が一度も来ないので、何も書かれず、空のままでした。

## なぜ W 版が来るのか（WM_NOTIFYFORMAT）

コモンコントロール（リストビュー、ツリービュー、ツールチップなど）は、作られたときに親の窓へ **`WM_NOTIFYFORMAT`**（`&H55`、`lParam` は `NF_QUERY` = 3）を送り、「通知は A 版と W 版のどちらがいいですか」と尋ねます。

- 親が **`NFR_ANSI`**（1）と答えれば A 版（`LVN_GETDISPINFO` = -150）
- 親が **`NFR_UNICODE`**（2）と答えれば W 版（`LVN_GETDISPINFOW` = -177）

ふつうは親が自分では答えず、`DefWindowProc` が答えます。`DefWindowProc` は、その窓が Unicode の窓なら `NFR_UNICODE` と答えます。

- **ActiveBasic 4.24** の `RegisterClassEx` は `RegisterClassExA` です。窓は ANSI なので、通知は A 版で来ます。
- **ActBa64** の文字列は UTF-8 です。日本語が化けないように、`RegisterClassEx` は `RegisterClassExW` を呼び、`DefWindowProc` は `DefWindowProcW` です。窓は Unicode なので、通知は W 版で来ます。

リストビューを `CreateWindowExA` で作ったか `W` で作ったかは関係ありません。親の答えだけで決まります。

## A 版で来るようにしてみる（NFR_ANSI）

まず、`MainWndProc` の頭で `WM_NOTIFYFORMAT` に `NFR_ANSI` を返してみました。

```
If dwMsg = WM_NOTIFYFORMAT Then
    MainWndProc = NFR_ANSI
    Exit Function
End If
```

すると通知は全部 -150 になり、表示が出ました。

![左が NFR_ANSI を返した版、右が返さない版（どちらも ActBa64 の 32 ビット）](/images/notify-ansi-ascii.webp)

ActBa64 の次の版には、これをソースを変えずにできる **コンパイルオプション `-notifyansi`** を入れます。付けると `_NOTIFY_ANSI` が定義され、Include の `DefWindowProc` / `DefFrameProc` / `DefMDIChildProc` が `WM_NOTIFYFORMAT` に `NFR_ANSI` を返します。付けなければ、これまでどおり W 版です。

```
actba64 win1.pj -actba32 -notifyansi -o win1.exe
```

## でも日本語は化ける

`wsprintf` の書式を `"データ:%d 日本語"` にすると、A 版では化けました。

![左が AB4.24、右が ActBa64 の -notifyansi 版](/images/notify-ansi-jp.webp)

A 版の通知では、リストビューは `pszText` の中身を Shift-JIS（CP932）として読みます。ActBa64 の文字列は UTF-8 なので、英字は合っていても、日本語は別の字になります。

## 日本語も出す方法（W 版で答える）

日本語まで出すには、A 版に戻すのではなく、**W 版の通知に W 版で答えます**。W 版の通知では `pszText` は WCHAR（2 バイトの文字）のバッファで、`cchTextMax` はバイト数ではなく文字数です。そこで `lstrcpy` ではなく `MultiByteToWideChar` でワイド文字にして書きます。

`MainWnd.sbp` で、ActBa64 のために変えた行です。

```
'Unicode 版の通知。ActBa64 の窓は Unicode なので、リストビューはこちらを送ってくる
'（AB4 の窓は ANSI なので LVN_GETDISPINFO が来る）
Const LVN_GETDISPINFOW = LVN_FIRST-77

'Data0[] の文字コード。ActBa64 の文字列は UTF-8、AB4 は Shift-JIS（CP_ACP）
#ifdef _ACTBA64
Const DATA_CODEPAGE = CP_UTF8
#else
Const DATA_CODEPAGE = CP_ACP
#endif
```

```
Case LVN_GETDISPINFO, LVN_GETDISPINFOW   '仮想リストビューが画面更新に必要な情報を要求している
    Select Case pDispInfo->item.iSubItem
        Case 0:        'カラム0
            'テキストの場合
            if pDispInfo->item.mask And LVIF_TEXT Then
                If pDispInfo->hdr.code = LVN_GETDISPINFOW Then
                    'W 版: pszText は WCHAR のバッファ、cchTextMax は文字数
                    '変換して書く。入らなければ 0 が返る
                    If MultiByteToWideChar(DATA_CODEPAGE, 0, Data0[pDispInfo->item.iItem], -1, pDispInfo->item.pszText As WordPtr, pDispInfo->item.cchTextMax) = 0 Then
                        MultiByteToWideChar(DATA_CODEPAGE, 0, "バッファ不足", -1, pDispInfo->item.pszText As WordPtr, pDispInfo->item.cchTextMax)
                    End If
                Else
                    '表示バッファが足りているかチェックしてから文字列をコピーしている
                    if lstrlen( Data0[pDispInfo->item.iItem] ) < pDispInfo->item.cchTextMax Then
                        lstrcpy( pDispInfo->item.pszText, Data0[pDispInfo->item.iItem] )
                    Else
                        lstrcpy( pDispInfo->item.pszText, "バッファ不足" )
                    End If
                End If
            End If
    End Select
```

```
wsprintf(buf,"データ0:%d",i)
```

ポイントは 3 つです。

- `Case` に `LVN_GETDISPINFOW` を足す。`-177` を足すだけで `lstrcpy` のままだと、ワイド文字のバッファに UTF-8 のバイトを入れることになり、やはり化けます。
- W 版のときだけ `MultiByteToWideChar` で書く。AB4 では A 版しか来ないので、AB4 ではこれまでの `lstrcpy` の道を通ります。
- 文字コードは `#ifdef _ACTBA64` で選ぶ。ActBa64 の文字列は UTF-8 なので `CP_UTF8`、AB4 は Shift-JIS なので `CP_ACP` です。

![左が AB4.24、中が ActBa64 の 32 ビット、右が ActBa64 の 64 ビット](/images/notify-after.webp)

同じソースで、AB4.24・ActBa64 の 32 ビット・64 ビットの 3 つとも「データ0:2」「データ0:3」…と日本語で出ました。

## まとめ

- ActBa64 の窓は Unicode なので、コモンコントロールの通知は W 版（`LVN_GETDISPINFOW` = -177 など）で来ます。
- 通知の形は、コントロールが親に `WM_NOTIFYFORMAT` で尋ねて決めます。`NFR_ANSI` と答えれば A 版になります。ActBa64 の次の版では `-notifyansi` で切り替えられます。
- ただし A 版では日本語が化けます。日本語を出すなら、W 版の通知を受けて `MultiByteToWideChar` で書くのが確かです。
