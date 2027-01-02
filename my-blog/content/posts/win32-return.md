---
title: "Win32 アプリを見直す ― C# から Win32 へ戻る理由"
date: 2027-01-02T10:30:00+09:00
draft: false
featured_image: "/images/win32-return/windows.webp"
description: "AI がコードを書く時代に、古い Win32 API を再評価する動きがある。コードの長さは前ほど負担ではなくなり、起動の速さが残る。同じ窓を Win32・Windows Forms・WPF で作って起動を測り、C# から Win32 へ戻った ViewerBy2nd と、ActiveBasic と Win32 の相性の話をする。"
tags: ["Actba64", "ActiveBasic", "Win32", "C#", ".NET", "WinUI 3", "AI", "ViewerBy2nd"]
categories: ["技術"]
author: "ブログ管理者"
---

# Win32 アプリを見直す

Windows のアプリを作るなら C# と .NET。新しい画面なら WinUI 3。Win32 API を直接呼ぶのは、昔のやり方。長いあいだ、そう言われてきました。

そんな中で、Win32 を再評価する動きもあります。昨年 12 月 30 日には、元 Microsoft の David Sobeski さんの「Win32 に戻ろう」という主張が[記事になりました](https://www.windowslatest.com/2026/12/30/go-back-to-win32-an-ex-microsoft-exec-says-c-really-killed-windows-app-development-and-in-the-age-of-ai-coding-agents-the-old-api-can-do-it-all/)。Win32 を土台から外したのが間違いで、AI がコードを書く今なら戻れる、という話です。

これは一人の技術者の提言で、業界全体が Win32 に戻り始めたわけではありません。それでも、私には思い当たることがありました。

私のアプリも、C# から Win32 へ戻ってきたからです。

## ViewerBy2nd は C# から戻ってきた

2 台目のモニターに資料を映す [ViewerBy2nd](/viewerby2nd/) は、3 つの言語で作り直してきました。

| 時期 | 言語 | 画面の作り方 |
|---|---|---|
| 2021 年〜2023 年 | C#（.NET 6） | WPF・Windows Forms・WinUI 3 を試した |
| 2025 年 | Lazarus（Free Pascal） | Lazarus の部品 |
| 2026 年〜 | ActBa64（ActiveBasic） | **Win32 API** |

今の版は、Win32 の窓の上に、画像は GDI+、動画は Media Foundation と、Windows に入っている部品で映しています。一緒に配る DLL は、PDF を読む `pdfium.dll` だけです。.NET のランタイムも要りません。（くわしくは [v2.0.0 の記事](/posts/viewerby2nd-v2/)）

## コードの長さは、前ほど負担ではない

Win32 が敬遠された大きな理由は、長いことです。文字とボタンが 1 つずつの窓でも、これだけ書きます。

```basic
#USEWINDOW=1

Const ID_BUTTON = 100

Function WndProc(hWnd As HWND, msg As DWord, wParam As WPARAM, lParam As LPARAM) As LRESULT
    WndProc = 0
    Select Case msg
        Case WM_CREATE
            CreateWindowEx(0, "STATIC", "こんにちは", WS_CHILD Or WS_VISIBLE, 20, 20, 200, 24, hWnd, 0, GetModuleHandle(0), 0)
            CreateWindowEx(0, "BUTTON", "押す", WS_CHILD Or WS_VISIBLE, 20, 56, 100, 30, hWnd, ID_BUTTON, GetModuleHandle(0), 0)
        Case WM_COMMAND
            If (wParam And &HFFFF) = ID_BUTTON Then MessageBox(hWnd, "押しました", "Win32", MB_OK)
        Case WM_DESTROY
            PostQuitMessage(0)
        Case Else
            WndProc = DefWindowProc(hWnd, msg, wParam, lParam)
    End Select
End Function

Dim wc As WNDCLASSEX
wc.cbSize = SizeOf(WNDCLASSEX)
wc.lpfnWndProc = AddressOf(WndProc)
wc.hInstance = GetModuleHandle(0)
wc.hCursor = LoadCursor(0, MAKEINTRESOURCE(IDC_ARROW))
wc.hbrBackground = COLOR_BTNFACE + 1
wc.lpszClassName = "HelloWin32"
RegisterClassEx(VarPtr(wc))

CreateWindowEx(0, "HelloWin32", "Win32 の窓", WS_OVERLAPPEDWINDOW Or WS_VISIBLE, 100, 100, 320, 180, 0, 0, GetModuleHandle(0), 0)

Dim m As MSG
While GetMessage(VarPtr(m), 0, 0, 0) > 0
    TranslateMessage(VarPtr(m))
    DispatchMessage(VarPtr(m))
Wend
```

35 行あります。Windows Forms なら、この半分もかかりません。

人が手で打つなら、この差は毎回効いてきます。でも、AI が書くなら話は別です。窓の登録もメッセージのループも、決まった形です。[Lazarus の 40 本を移植したとき](/posts/actba64-lazarus-port/)は、約 21,700 行を Claude が書きました。手で打つなら、始める前にあきらめていた量です。

ただし、軽くなったのは**書く**負担です。読む、確かめる、直す負担は残ります。行が増えれば、不具合の隠れる場所も増えます。

## 起動は速いのか、測ってみた

Win32 のアプリは、速く起動する可能性があります。アプリと Windows のあいだに挟まるものが少ないからです。.NET のアプリは、窓を出す前に、まずランタイムを用意します。

本当に差が出るのか、文字とボタンだけの同じような窓を 3 つ作って測りました。

![左から Win32、Windows Forms、WPF で作った窓](/images/win32-return/windows.webp)

| 作り方 | 窓が出るまで | 使うメモリー |
|---|---:|---:|
| **Win32（ActBa64）** | **約 50 ms** | **約 2 MB** |
| Windows Forms（.NET 10） | 約 167 ms | 約 10 MB |
| WPF（.NET 10） | 約 458 ms | 約 59 MB |

Win32 は、Windows Forms の約 3 分の 1、WPF の約 9 分の 1 の時間で窓が出ました。

exe の大きさは約 158 KB です。使わない手続きを省く `-X` を付けると、12 KB になりました。

測り方は次のとおりです。

- 起動してから、窓が見えて返事をするまでの時間。21 回の真ん中の値
- メモリーは、起動して約 0.7 秒後の専用メモリー（ほかのアプリと共有しない分）
- CPU は Ryzen 7 7735HS、OS は Windows 11。.NET は Release ビルドで、ほかの設定はそのまま
- 続けて何度も起動したときの値。パソコンをつけた直後の 1 回目は測っていない

**WinUI 3 は測っていません。** .NET を先に機械語にしておく Native AOT も試していません。

## Win32 なら必ず速い、ではない

「可能性」と書いたのには、わけがあります。

先ほどの記事には、逆の例も出てきます。Windows の「ファイル名を指定して実行」は、C# と WinUI 3 で作り直されました。Native AOT を使った新しい版は 94 ms、古い Win32 の版は 103 ms で開くそうです。作り方しだいで、C# でも速くなります。

また、私が測ったのは、ほとんど空の窓です。起動のときに大きなファイルを読めば、Win32 でも待たされます。

Win32 には、ほかにも弱い所があります。

- **見た目が古い。** 写真の左のボタンは、昔の Windows の形です。今の形にするには、マニフェストという設定が要る
- **新しい画面は苦手。** なめらかな動きや、大きさに合わせて並びが変わる画面は、自分で作ることになる
- **メモリーの扱いを間違えやすい。** 番地をそのまま渡すので、間違えると落ちたり、データを壊したりする

動きの多い画面や、大勢で作るアプリなら、C# や WinUI 3 を選ぶ理由は十分にあります。小さくて、すぐ開いてほしい道具に、Win32 が合います。

## ActiveBasic は Win32 と相性が良い

Win32 に戻るといっても、C や C++ に戻る必要はありません。ActiveBasic（AB）は、もともと Win32 API をそのまま呼べる BASIC です。

- **宣言を書かずに呼べる。** 上のコードの `CreateWindowEx` も `WNDCLASSEX` も、宣言は付いてくる。C# では、API ごとに宣言を用意する（作ってくれる道具もある）
- **型の形が同じ。** `Type` で作った構造体を、`VarPtr` でそのまま API に渡せる
- **Windows から呼んでもらえる。** `AddressOf` で手続きの番地を渡せば、窓のメッセージを受け取れる
- **exe だけで動く。** 別に入れるランタイムは無い

`hWnd` や `WM_COMMAND` など、名前も C と同じです。ネットや本にある C の Win32 の例を、ほぼ 1 行ずつ移せます。AI に頼むときにも助かります。ActiveBasic の見本は少なくても、Win32 の見本は 30 年分あるからです。

長い決まり文句を書きたくないときは、ProjectEditor で部品を置いて窓を作れます。その中身も Win32 です。

## まとめ

- Win32 の弱点だった「コードが長い」は、AI が書くなら前ほど重くない
- 小さな窓では、起動の速さとメモリーの少なさに、はっきり差が出た
- ActiveBasic なら、BASIC のまま Win32 を使える

新しい枠組みは、何度も入れ替わってきました。そのあいだも、Win32 はずっと動いています。

とはいえ、私は新しい技術を否定したいわけではありません。実際に、WPF、Windows Forms、WinUI 3、Lazarus と、いくつもの開発環境を試してきました。そのうえで、今作りたいソフトには、Win32 と BASIC の組み合わせが合っていると判断しました。

技術は、新しいか古いかではなく、目的に合っているかどうかで選びたいと思います。

Win32 の窓を自分で作ってみたい人は、[ActBa64 Win32プログラミング講座](/win32/)（全 33 回）からどうぞ。

---

ActiveBasic は山本大祐さん（Discoversoft）の作品です。ActBa64 は ActiveBasic との互換を目標にした個人の実装で、ActiveBasic 公式とは関係ありません。
