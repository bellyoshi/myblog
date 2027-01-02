# ActBa64 不具合メモ（リファレンス作成中に見つけたもの）

作成: 2026-12-15
確認に使ったもの: `C:\Users\bellm\source\repos\ActBa64\release\actba64.exe`（2026-12-11 ビルド）
再現用のプログラムと出力: `C:\Users\bellm\source\repos\myblog\my-blog\drafts\reftest\`
（`run.bat` をダブルクリックすると、そのフォルダの `*.abp` を全部コンパイルして実行し、`名前.compile.txt` と `名前.out.txt` に保存します）

直したら、下の「再現」を `actba64.exe` で動かし、期待する結果になることを確かめてください。
ブログのリファレンス（`my-blog\static\ref\`）は、いまは不具合を避ける書き方で書いてあります。


## 1. クラスのメソッドが返す String を、呼び出しだけで Print すると数が出る【修正済み】

**直っています（2027-01-02 に確認）。** v0.3.2 では数が出て、v0.3.5 では期待どおりに出ました（v0.3.3 と v0.3.4 は試していません）。v0.3.8、v0.4.0、v0.4.1、v0.4.2 でも、64bit と 32bit の両方で期待どおりです。

### 再現（drafts\reftest\class2.abp を短くしたもの）
```
Class Kame
    Public
    name As String
    Sub Kame(n As String)
        name = n
    End Sub
    Function Report() As String
        Report = name + " です"
    End Function
End Class

Dim r As Kame("ロクヨン")
Dim s As String
s = r.Report()
Print s
Print "[" + r.Report() + "]"
Print r.Report()
```

### 期待
```
ロクヨン です
[ロクヨン です]
ロクヨン です
```

### 実際（class2.abp の出力）
```
ロクヨン は 8 歩
[ロクヨン は 8 歩]
13268212          ← 3 行目だけ、文字列ではなく数（番地らしい値）
```

- 変数に入れる・ほかの文字列とつなぐと正しい。`Print` の式がメソッド呼び出しだけのときに、戻り値の型が String と見なされていないらしい。
- ポインタ経由（`Print p->Report()`）も v0.3.2 では数が出た。こちらも v0.3.5 で直っている。
- 見る場所の候補: `Print` の式の型を決める処理（`src\actba64\AstLowerRtPrintCp.abp` まわり、式の型を返す関数）。メソッド呼び出しのノードで、Class のメソッドの戻り型を引いていないのでは。


## 2. Print Using / Using$ で、ちょうど半分のときの丸めがばらばら

### 再現（drafts\reftest\using2.abp）
```
Print Using$("###.#", 2.25)
Print Using$("###.#", 2.35)
Print Using$("###.#", 2.45)
Print Using$("###.#", 2.75)
```

### 期待（N88-BASIC と同じ四捨五入なら）
```
  2.3
  2.4
  2.5
  2.8
```
（2.35 と 2.45 は 2 進数ではちょうど半分ではないので、ずれてもしかたがないが、2.25 と 2.75 は 2 進数でもちょうど半分）

### 実際
```
  2.2
  2.3
  2.5
  2.7
```

### 原因の見当（`Include\default\UsingDig.abp`）
- `PuHalf` が「半分」を `0.5` を 10 で割って作る（0.05 は 2 進数で表せず、少し小さくなることがある）。
- `PuRound` はそれを足すだけで、そのあと `PuDigStep` が `x / scale`（scale は 0.1, 0.01 … これも誤差を持つ）で 1 けたずつ取り出して `Fix` で切り捨てる。
- 2.25 + 0.05 が 2.2999999999999998 になり、それを 0.1 刻みで切り捨てて 2.2 になっていると思われる。

### 直し方の案
小数 frac けたなら、`n * 10^frac` を作ってから 0.5 を足し、整数に切り捨てる（`PuTruncD`）。その整数の十進数字を並べて、後ろから frac けたのところに小数点を入れる。けたを取り出すときに小数で割らないので、誤差が入らない。
（`n * 10^frac` 自体の誤差は残るので、2.35 のような 2 進数でちょうど半分でない数の結果は、作り方しだいで変わる）


## 3. Left$ の n がマイナスのとき、定数の畳み込みと実行時で結果が違うかもしれない

### 再現（drafts\reftest\hamidasu.abp の 2 行目）
```
Print "[" + Left$("ABC", -1) + "]"
```

### 実際
```
[ABC]
```

- コンパイラーの定数畳み込み（`src\actba64\AstLowerStrUtil.abp` の `LowStrLeft`）は `n < 0` を 0 にするので、畳み込まれれば `[]` になるはず。実際は `[ABC]` だったので、この式は実行時の処理を通っていて、実行時は全部返しているらしい。
- どちらが正しいか（ActiveBasic 4.24 ではどうなるか）を決めて、2 つをそろえる。
- 変数で書いた場合（`n = -1 : Print Left$(s, n)`）も確認したい（未確認）。


## 4. 文字列と数を + でつなぐと、エラーにならずに何も出ない

### 再現（drafts\reftest\s_concat_err.abp）
```
Print "点数: " + 64
```

### 期待
コンパイルエラー（型が合わない）にするか、`点数: 64` と出す。

### 実際
コンパイルは通り（エラーも warning も出ない）、実行しても何も出ない（出力が 0 バイト）。
実行中に落ちているのか、空の文字列になっているのかは未確認。

## 5. docs の食いちがい（コードの不具合ではない）
1. `Hex$` / `Oct$` には Long 版（`StrUtils.abp`）のほかに QWord 版（`Int64Str.abp`）がある。language.md には 32 ビットの説明しかない
2. `Min` / `Max` は Long だけ（language.md に型の説明が無い）
3. `Lower$` はあるが `Upper$` が無い
4. `Using$` / `UsingStr$`、`StrI64$` / `StrU64$`、`StrS$` が language.md の関数一覧に出てこない
5. different.md では `Val` が `StrUtils.abp` にあることになっているが、実際は `Val.abp`
6. unicode-api.md が「UTF-8 を渡せる」としている `TextOut`・`DrawText`・`InsertMenu`・`RegisterClassEx` など 18 個が、Include の Declare にもラッパーにも見つからなかった（コンパイラーの中で W 版に置き換えているなら問題なし。要確認）
