# ActBa64 リファレンス 命令一覧（下書き 2）

決まり: ページに載せるコードは、actba64.exe でコンパイルして動かしてから載せる（drafts/reftest の run.bat）。

作成: 2026-12-15
元にしたもの: docs/language.md（§1〜§7）と src のソース
  - コンパイラーの組み込み: src/actba64/ParserFactor.abp の BIK_ 定数（25 個）、ParserCmd.abp
  - 自動で読み込むライブラリ: Include/default/default.idx の .abp
  - #console: Include/console、#n88basic: Include/N88BASIC、DirectX: Include/d3d11
除いたもの: 中だけで使う関数（Basic*、BaFile*、StrU_*、N88_*、Pu*、Gw* など）と、
           UTF-8 を受け取れるように包み直した Win32 API（SetWindowText など）

印
  ↗ ほかの講座にある → 早見（書式と 1 行の説明）＋講座へのリンクだけ
  ◎ どこの講座にもない・つまずきやすい → 会話でしっかり説明する
  ○ どこの講座にもない → 短いページ（Hex$ のページの形）
  ・ 早見表に 1 行だけ

講座の略号
  亀=kame  基=basic  差=diff  W=win32  DX=directx  デ=debug  テ=test

リンク先は、各講座のページの <code> に出てくる命令から拾いました（一部は目次の題名から）。


## TODO（あとで）
- Forms.sbp：リファレンスには入れず、別の講座にする（いまは保留）
- v0.3.1 ができたら：drafts/reftest/run.bat を v0.3.1 でもう一度実行し、ページの「実行したところ」と食いちがいがないか確かめる。不具合（drafts/actba64-bugs.md）が直っていれば、ページの書き方を見直す（例: Class のページで Print r.Report() が使えるか）
- 仕上げ：ブログのトップページからリファレンスへのリンク、各ページの前後のページへのリンク、drafts/reftest の片付け

## 1. 書き方の決まり・ディレクティブ
↗ #console                       差01
↗ #n88basic / #prompt            W26、差01（#prompt の昔話）
↗ #include "..." / <...>         差09
○ #define / #ifdef / #ifndef / #else / #endif   条件付きコンパイル（_ACTBA64 / _WIN64）。デ12 にも少し   → ref/ifdef（作成済み・動作確認済み）
・ #strict                       型の変換を warning にする
・ #resource                     ファイルを exe に埋め込む
↗ #USEWINDOW（.pj だけ）         差01
・ コメント（' と /* */）
・ 行の継続（_）
・ : で文をつなぐ
○ 行番号 / *ラベル              GoTo とあわせて   → ref/goto（作成済み・動作確認済み）
・ Ex"..."（エスケープ付きの文字列）
・ &H（16 進のリテラル）


## 2. 型・宣言
↗ Dim                            亀07・亀08、基03（配列は基14）
↗ 型の一覧                       基03（Byte / Integer / Long / Single / Double / String）
↗ Const                          基11
↗ 配列                           基14
↗ Type ... End Type              基15
↗ Sub ... End Sub                基09
↗ Function / ByRef / ByVal / Exit Function   基10
↗ ポインタ（*T、p[i]）           基16
↗ Virtual / Override             差07
↗ cdecl                          差08
↗ Declare ... Lib                基20（SetConsoleTextAttribute）
↗ Export（DLL を作る）           W29
◎ Class ... End Class            ref/class（作成済み・動作確認済み）
○ Inherits / Super   → ref/inherits（作成済み・動作確認済み）
○ New / Delete   → ref/class（作成済み・動作確認済み）
○ TypeDef   → ref/typedef（作成済み・動作確認済み）
○ Enum ... End Enum   → ref/enum（作成済み・動作確認済み）
・ 省略できる引数                Function F(a)(b) の 2 つ目の括弧
・ DWord / Word / Int64 / QWord  基03 に無い型


## 3. 流れを変える
↗ If / ElseIf / Else / End If    亀10・亀11、基05
↗ Select Case                    基06
↗ For ... To ... Step / Next     亀12、基07
↗ While / Wend、Do / Loop        亀13、基08
↗ Exit Do / Exit While           亀13、基08
○ Exit For   → ref/exitfor（作成済み・動作確認済み）
○ Continue For / While / Do   → ref/exitfor（作成済み・動作確認済み）
◎ With ... End With              ref/with（作成済み・動作確認済み）
○ GoTo / GoSub / Return   → ref/goto（作成済み・動作確認済み）
・ End
・ ExitProcess(n)                テ02 で終了コードに使っている
↗ Debug                          デ講座
・ Let


## 4. 演算子
↗ + - * / \ Mod                  亀06、基02
↗ = <> < > <= >=                 亀11
↗ And / Or / Xor / Not           W02
◎ If の中の And / Or はビット演算   ref/andor（作成済み・動作確認済み）
○ & と +（文字列をつなぐ）   → ref/concat（作成済み・動作確認済み）
○ ^（累乗）   → ref/pow（作成済み・動作確認済み）
○ << / >>   → ref/shift（作成済み・動作確認済み）
○ As（型を変える）              直前の項だけにかかる   → ref/ascast（作成済み・動作確認済み）
○ += -= *= /=  と  ++ / --   → ref/assignop（作成済み・動作確認済み）
・ 演算の強さの順番


## 5. 画面の入出力
↗ Print                          亀05、基02
↗ Input                          亀09、基04
↗ Locate / Cls                   亀16、基20
↗ Sleep                          基20
◎ Print Using                    ref/using（作成済み・動作確認済み）
○ Using$ / UsingStr$             Print Using の文字列版（docs に書かれていない）   → ref/using（作成済み・動作確認済み）
○ Write                          カンマ区切りで出す   → ref/write（作成済み・動作確認済み）
・ Beep


## 6. 文字列の関数
↗ Len                            基13（Len("あいう") も）
↗ Left$ / Mid$ / Right$          基13
↗ Asc / Chr$                     基13
↗ Str$ / Val                     基13
↗ Hex$                           基13
↗ InStr                          基13
↗ Lower$                         基13（※ Upper$ は無い）
↗ Space$ / String$               基13・基12
↗ Date$ / Time$                  基13
○ Oct$   → ref/hex（作成済み・動作確認済み）
○ StrD$ / StrS$   → ref/strd（作成済み・動作確認済み）
・ StrI64$ / StrU64$             docs に書かれていない
・ InStrCI / StrEqCI / StartsWith / StartsWithCI
・ BaseName$ / DirOf$ / FileNameOnly$ / EndsWithExt / ChangeExtension$
・ ZeroString
・ _splitpath / strstr
・ s[n]（1 バイトずつ読む）
・ StrPtr / MakeStr


## 7. 数・数学の関数
↗ Abs / Sgn / Int / Fix / Sqr    基12
↗ Sin / Cos / Tan / Atn / Exp / Log / MathPi   基12
↗ Rnd / Randomize                亀14、基12
○ CInt / CDbl / CSng / CDWord    CInt は四捨五入（0.5 は 0 から遠いほう）   → ref/cint（作成済み・動作確認済み）
・ SinDeg / CosDeg / DegToRad / RadToDeg
・ Log10 / MathE
・ RandomizeSeed / rand / srand
・ Min / Max                     ※ Long だけ
・ MathDiv / MathMod
・ pow / ipow / ldexp / frexp


## 8. ファイル
↗ Open / Close / Print # / For Append   基17
↗ Input # / Eof                  基18
↗ Field / Get # / Put # / Lof    基19
↗ Kill / MkDir                   基19
↗ Exec                           基17
○ Write #   → ref/write（作成済み・動作確認済み）
・ Loc
・ ChDir


## 9. メモリ・ポインタ
↗ VarPtr / SizeOf                基16
↗ malloc / calloc / free         基16
↗ GetDWord / SetDWord            基16
◎ AddressOf と関数ポインタ（*Function / *Sub）   ref/funcptr（作成済み・動作確認済み）
○ realloc / memcpy / FillMemory   → ref/memcpy（作成済み・動作確認済み）
○ GetByte / GetWord / GetSingle / GetDouble、Set〜 も   → ref/getset（作成済み・動作確認済み）
・ ELM


## 10. Windows の窓まわり
↗ MsgBox                         差02
↗ RAD・ボタン・メニューなど      W05〜W25
★ Win32 API の一覧              ref/index.html の最後に統合（781 個、名前だけ、U8 の印。検索欄は命令と共通）。ref/win32api/ は ref/#win32api へ転送
○ Window / DelWnd
・ InsMenu
・ RGB
・ LOWORD / HIWORD / LOBYTE / HIBYTE / MAKELONG / MAKEWORD
・ MakeIntResource
・ GetBasicColor
○ Forms.sbp（Form / Button / Label ...）   どこの講座にもない。別ページ群にする候補


## 11. N88-BASIC モード（#n88basic）
↗ LINE / CIRCLE / PSET / LOCATE / CLS / INKEY$   W26
○ PAINT
○ COLOR / COLOR = (パレット, &Hgrb)
○ Input$(n)
・ Screen / Console
・ ColorBlack など 8 色の関数 / ColorCode
・ DATA / READ（-pN88 / -pAB2 のとき）


## 12. DirectX（Include/d3d11）
↗ dx_Init / dx_Quit / dx_BeginScene / dx_Clear / dx_Present   DX02
↗ dx_DrawText                    DX03
↗ D3DCOLOR_XRGB など             DX04
↗ CImage2D                       DX05・DX06
↗ CRectPolygon                   DX09
↗ CMeshModel                     DX10
↗ CAudio                         DX11・DX12
↗ CAudio3D / CListener           DX13
↗ CInputKeyboard                 DX16
・ dx_SetProjection / dx_SetCamera / dx_SetCullMode   DX09・DX10 で使っているか要確認
・ ライト（dx_SetDefaultLight など）                  DX10 で使っているか要確認
・ CInputMouse
・ dx_KeyDown / dx_RestoreDevice / dx_GetDevice


## 13. 参考: -pAB2 のときだけ使えるもの
・ GetWndMsg / SendWndMsg / ShowWnd / WndPos / OwnerWnd
・ ClipStr$ / SetClipStr / CmdLine$ / CurDir$
・ KLen / KMid$（文字単位）
・ SelectPrinter / LPrint
・ Data / Read


## 数
分類              ↗    ◎    ○    ・   合計
1  ディレクティブ    4    0    2    7     13
2  型・宣言         12    1    4    2     19
3  流れ              6    1    3    3     13
4  演算子            3    1    5    1     10
5  画面              4    1    2    1      8
6  文字列            9    0    2    7     18
7  数学              3    0    1    6     10
8  ファイル          5    0    1    2      8
9  メモリ            3    1    2    1      7
10 窓                2    0    2    5      9
11 N88               1    0    3    3      7
12 DirectX           9    0    0    4     13
13 AB2（参考）       0    0    0    5      5
------------------------------------------
合計                61    5   27   47    140 項目

→ 会話でしっかり書くのは 5 ページ（Class、With、If の中の And / Or、Print Using、関数ポインタ）
→ 短いページは 27
→ 残りの 108 項目は、早見＋講座へのリンクか、早見表の 1 行だけ


## 作ったページの扱い
- ref/mid（Left$ / Mid$ / Right$）は基13 と重なる。早見の箱だけ残して、会話は基13 へのリンクにする
  （UTF-8 で 3 バイトになる話は、差05「文字は UTF-8」へのリンクでもよい）
- ref/hex（Hex$ / Oct$）も Hex$ は基13 にある。Oct$ と QWord 版のことだけ書く短いページにする


## docs とソースで食いちがっていたところ
1. Hex$ / Oct$ は Long 版（StrUtils.abp）のほかに QWord 版（Int64Str.abp）もある。language.md には 32 ビットの説明しかない
2. Min / Max は Long だけ
3. Lower$ はあるが Upper$ が無い
4. Using$ / UsingStr$、StrI64$ / StrU64$、StrS$ は language.md の関数一覧に出てこない
5. different.md では Val が StrUtils.abp に入っていることになっているが、実際は Val.abp
6. Locate は console/Locate.abp と N88BASIC/n88graph.abp の 2 か所にある（モードで中身がちがう）
7. Left$("ABC", -1) は実際には "ABC"（全部）を返す。コンパイラーの定数畳み込み（AstLowerStrUtil.abp の LowStrLeft）は n < 0 を 0 にして空を返す作りなので、定数で畳まれたときと実行時とで結果が変わるかもしれない
8. Class のメソッドが返す String を Print r.Report() のように呼び出しだけで Print すると、文字列ではなく数（番地らしい値）が出る。s = r.Report() と変数に入れるか、"[" + r.Report() + "]" とつなぐと正しく出る（drafts/reftest/class.abp・class2.abp）
9. Print Using / Using$ で、ちょうど半分のときの丸め方が一定しない："###.#" で 2.25→2.2、2.35→2.3、2.45→2.5、2.75→2.7（drafts/reftest/using2.abp）
