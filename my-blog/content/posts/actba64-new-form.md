---
title: "ActBa64 の「ActBa独自PJ作成」→「新しいフォーム」を使ってみる（同じソースが Linux でも動く）"
date: 2026-12-19T08:00:00+09:00
draft: false
featured_image: "/images/actba-newform-04-windows.webp"
description: "（開発中の機能）ActBa64 の ProjectEditor にある「ActBa独自PJ作成」→「新しいフォーム」で、フォームのプロジェクトを作り、ボタンを置いて動かしてみた。同じソースを -linux でコンパイルすると、WSL の X11 の窓でも動く。そのために足した Override と #ifdef _LINUX の話も。"
tags: ["Actba64", "ActiveBasic", "フォーム", "Linux", "RAD"]
categories: ["技術"]
author: "ブログ管理者"
---

# ActBa64 の「新しいフォーム」を使ってみる

ActBa64 の ProjectEditor には、ActiveBasic 4 の「AB4プロジェクト作成」とは別に、**ActBa64 独自のプロジェクト**を作るメニューがあります。ファイル メニューの **「ActBa独自PJ作成」→「新しいフォーム」** です。

これで作ったフォームは、Windows ではふつうの窓に、`-linux` でコンパイルすると Linux の X11 の窓になります。**同じソースのまま**です。

今回は実際に操作して、Windows と Linux（WSL）の両方で動かしてみました。

> **注意:** 「新しいフォーム」とフォームデザイナー、`Forms.sbp` は**まだ開発中の機能**です。メニューの場所、できるファイルの中身、使える部品などは、これから変わることがあります。この記事は 2026 年 12 月時点（ProjectEditor 0.3.2）の動きです。

## 1. 「新しいフォーム」を選ぶ

ProjectEditor を起動して、ファイル → ActBa独自PJ作成 → 新しいフォーム を選びます。

![ファイル メニューの「ActBa独自PJ作成」→「新しいフォーム」](/images/actba-newform-01-menu.webp)

プロジェクトを開いていないときは、一時フォルダー（`%TEMP%\ActBa64Temp\NewN\`）に次の 3 つのファイルが作られ、そのプロジェクトが開きます。保存先は、保存するときか終了するときに尋ねられます。

| ファイル | 中身 |
|---|---|
| `project1.pj` | プロジェクト。`#SOURCE` に `project1.abp` と `Form1.abp` |
| `project1.abp` | メイン。`#include <Forms.sbp>` と、Form1 を出す 3 行 |
| `Form1.abp` | `Form` を継承した `Form1` のクラス |

メインはこれだけです。

```vb
#include <Forms.sbp>                ' Application / Form と部品のクラス
Dim mainForm As Form1               ' スタック上で Form1 の ctor が走る
Application.Initialize()
Application.Run(mainForm)           ' 窓を表示してメッセージループ。閉じたら戻る
```

すでにプロジェクトを開いているときは、`Form2.abp` などを書いて `.pj` の `#SOURCE` に足します。

## 2. デザイナーで部品を置く

`Form1.abp` はすぐにデザイナーの画面で開きます。左のツールボックスで Button を選んでフォームを押し、Label も同じように置きました。

![デザイナーで Button と Label を置いたところ](/images/actba-newform-02-designer.webp)

ツールボックスにあるのは Button / Image / Panel / CheckBox / RadioButton / EditBox / Label / GroupBox です。F12 でコードとデザイナーを切り替えられます。

## 3. ボタンをダブルクリックして処理を書く

Button1 をダブルクリックすると、コードの画面に切り替わり、`Button1Click` の `Sub` と、それを呼ぶ `WndProc` の行が書き足されます。中に 1 行だけ書きました。

```vb
Sub Button1Click()
    Label1.SetCaption("こんにちは")
End Sub
```

![デザイナーが書いた Form1 のコード](/images/actba-newform-03-code.webp)

コード全体はこうなりました。`InitializeComponent` の中はデザイナーが書いた位置・大きさ・見出しです。

```vb
Class Form1
    Inherits Form
Private
    Button1 As Button
    Label1 As Label
Public
    Override Function WndProc(msg As DWord, wParam As WPARAM, lParam As LPARAM) As LRESULT
        If msg = WM_COMMAND Then
            If HIWORD(wParam) = BN_CLICKED Then
                If lParam = Button1.Handle Then Button1Click()
            End If
        End If
        WndProc = Super.WndProc(msg, wParam, lParam)
    End Function
Private
    Sub Button1Click()
        Label1.SetCaption("こんにちは")
    End Sub

    Override Sub InitializeComponent()
        Width = 400
        Height = 300
        Caption = "Form1"

        Button1.Left = 58
        Button1.Top = 48
        Button1.Width = 75
        Button1.Height = 25
        Button1.Caption = "Button1"
        AddControl(Button1)

        Label1.Left = 58
        Label1.Top = 137
        Label1.Width = 100
        Label1.Height = 20
        Label1.Caption = "Label1"
        AddControl(Label1)
    End Sub
End Class
```

## 4. Windows で動かす

F5 で実行し、Button1 を押すと、Label1 が「こんにちは」に変わりました。

![Windows で動かして Button1 を押したところ](/images/actba-newform-04-windows.webp)

## 5. 同じソースを Linux で動かす

同じ 3 つのファイルを、そのまま `-linux` 付きでコンパイルします。

```powershell
actba64.exe project1.pj -linux -o project1
```

できるのは x86-64 の ELF です。`libX11.so.6`（窓）と `libfreetype.so.6`（文字）を呼ぶので、動的リンクになります。WSL（WSLg）で起動すると、X11 の窓が出ました。

![WSL で動かした Linux 版の Form1](/images/actba-newform-05-linux.webp)

Button1 を押すと、Label1 の文字が変わります。……が、**字が □ になりました**。

![Linux 版で Button1 を押したところ（日本語のフォントが無いので □ になる）](/images/actba-newform-06-linux-click.webp)

これは、この WSL に日本語のフォントが入っていないためです（`/usr/share/fonts/truetype` には `dejavu` と `ubuntu` しかありません）。ActBa64 の Linux 版のフォームは、OS のフォントから日本語の字のある P ゴシックを先に探し、無ければ DejaVu Sans などの欧文フォントを使います。日本語のフォントを入れれば日本語も出るはずです。ボタンを押してラベルを変える、という動き自体は Windows と同じでした。

## Linux でも動く仕組み

### mini Wine ではなく、薄いクラスの層にした

Linux で窓を開くやり方として、まず考えられるのは「mini Wine」です。`CreateWindowEx` や `DefWindowProc`、`BUTTON` などの Win32 API を Linux の上に自分で作り、Windows 向けのプログラムをそのまま動かす方法です。これならユーザーのコードは何も変えなくて済みます。

でも、この方法だと実行ファイルがとても大きくなります。窓・メッセージ・部品・GDI の API を、使うかどうかに関係なく、Win32 の決まりどおりに一通り真似ることになるからです。

そこで ActBa64 では、真似る場所を Win32 API ではなく **`Form` / `Button` などのクラス**にしました。`Forms.sbp` のクラスを薄い層にして、その下だけを Windows 用と Linux 用に書き分けています。ユーザーのコードが触るのはクラスのメンバーと `WndProc` に届くメッセージだけなので、真似る範囲が小さく済みます。今回の Linux 版の `project1` は 117,026 バイト（約 114 KB）でした。

### クラスの下の書き分け

`Forms.sbp` のクラスの中身は、Windows 用と Linux 用の 2 通り書いてあります。

| | Windows | Linux（`-linux`） |
|---|---|---|
| 窓 | `CreateWindowEx` | X11（`libX11.so.6` を `Declare` で呼ぶ） |
| ボタンなどの部品 | 子窓（`BUTTON` / `STATIC` / `EDIT` …） | 子窓を作らず、フォームが画素バッファに描いて `XPutImage` で写す |
| 文字 | `DEFAULT_GUI_FONT` | FreeType と OS のフォント |
| メッセージ | `WndProc` に届く | X のイベントを `WM_PAINT` / `WM_COMMAND` などに直して `WndProc` に届ける |

ユーザーが書くのは `Form` を継承したクラスと、`WndProc` と `InitializeComponent` だけなので、下が Windows でも X11 でも同じソースが通ります。押したボタンは、Linux 版でも `WM_COMMAND`（`BN_CLICKED`、`lParam` はボタンの `Handle`）として届きます。

これを書けるようにするために、コンパイラに 2 つ足しました。

### 足した機能 1: `Override`

ActiveBasic 4.24 の Class には、**中身のある `Virtual` と `Override` がありません**。AB4 で同じことをするには、vtable に自分でメソッドのアドレスを書き込んでいました。

ActBa64 では、基底の `Form` が

```vb
Virtual Sub InitializeComponent()
End Sub
```

のように中身のある `Virtual` を持ち、子の `Form1` が `Override Sub InitializeComponent()` で差し替えます。`WndProc` も同じで、自分で扱わないメッセージは `Super.WndProc(msg, wParam, lParam)` で親に渡します。

- 親に同じ名前の `Virtual` が無いのに `Override` を付けたり、`Override` を付けずに親の `Virtual` と同じ名前の `Sub` を書いたりすると、コンパイルエラーになります。付け忘れに気づけます
- vtable はオブジェクトを作るとき ctor より前に入れるので、基底の中から呼んでも子の `Override` へ行きます

`Form` は最初の `Show`（`Application.Run` の中）で `InitializeComponent()` を呼びます。ここで子の `Override` が呼ばれて、位置・大きさ・部品が入ります。

### 足した機能 2: `#ifdef _LINUX`

`-linux` でコンパイルすると、コンパイラが自動で **`_LINUX`** を定義します。`Forms.sbp` の部品のファイルは、どれもこう分かれています（`Forms/Button.sbp`）。

```vb
#ifdef _LINUX

' 押しボタン。押して離すと、親の WndProc に WM_COMMAND（BN_CLICKED、lParam = Handle）が届く
Class Button
    Inherits Control
Public
    Override Function LxKind() As Long
        LxKind = FORMS_K_BUTTON
    End Function
End Class

#else

' 押しボタン。押されると、親の WndProc に WM_COMMAND（BN_CLICKED）が届く
Class Button
    Inherits Control
Public
    Override Sub CreateHandle(parent As HWND)
        Handle = CreateWindowEx(0, "BUTTON", StrPtr(Caption), WS_CHILD Or WS_VISIBLE Or WS_TABSTOP Or BS_PUSHBUTTON, Left, Top, Width, Height, parent, 0, GetModuleHandle(0), 0)
        AfterCreate()
    End Sub
End Class

#endif
```

Windows 版は `CreateHandle` を `Override` して子窓を作り、Linux 版は「自分はボタンだ」と答えるだけで、描くのはフォームの側です。ここでも `Override` が効いています。

`#ifdef` / `#ifndef` / `#else` / `#endif` は、ユーザーのソースでも使えます。自動で定義されるのは `_AB_VER4`、`_ACTBA64`、64bit のときの `_WIN64` などと、`-linux` のときの `_LINUX` です。

## まだ無いこと

フォームはまだ開発中です。Linux 版のフォームには、まだ次のものがありません（[ActBa64 の language.md §7.8](https://github.com/bellyoshi/ActBa64/blob/main/docs/language.md) より）。

- 描画（GDI）
- 日本語の入力（IME）
- フォームは 1 つが前提（どのフォームを閉じてもループが終わる）。Windows 版も同じです

## まとめ

- ファイル → ActBa独自PJ作成 → 新しいフォーム で、`Forms.sbp` を使うプロジェクトが 3 つのファイルでできる
- デザイナーで部品を置き、ダブルクリックでクリックの処理を書ける
- 同じソースを `-linux` でコンパイルすると、X11 の窓で動く（日本語を出すには日本語のフォントが要る）
- Win32 API を真似る mini Wine にすると実行ファイルが大きくなるので、`Forms.sbp` のクラスを薄い層にして、その下を書き分けた
- そのために、AB4 には無い `Override`（中身のある `Virtual`）と、`-linux` で定義される `_LINUX` を足した
- どれもまだ開発中の機能なので、これから変わることがある
