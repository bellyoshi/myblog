// samples.js — ミニBASIC のサンプルと、サンプル ボタンの動き
const SAMPLES = {
  fib: `' フィボナッチ数を 15 個
a = 0
b = 1
i = 0
While i < 15
  Print a
  t = a + b
  a = b
  b = t
  i = i + 1
Wend
`,
  collatz: `' コラッツの問題: 偶数なら 2 で割り、奇数なら 3 倍して 1 足す。
' 27 から始めて、1 になるまで何回かかるか
n = 27
c = 0
m = n
While n <> 1
  If n Mod 2 = 0 Then
    n = n / 2
  Else
    n = n * 3 + 1
  End If
  If n > m Then
    m = n
  End If
  c = c + 1
Wend
Print c
Print m
`,
  perfect: `' 10000 までの完全数（自分以外の約数を足すと自分になる数）
n = 2
While n <= 10000
  s = 1
  d = 2
  While d * d <= n
    If n Mod d = 0 Then
      s = s + d
      If d * d <> n Then
        s = s + n / d
      End If
    End If
    d = d + 1
  Wend
  If s = n Then
    Print n
  End If
  n = n + 1
Wend
`,
};

// data-sample の付いたボタンを押すと、テキストエリアとファイル名を入れ替える
function setupSamples(srcEl, fnameEl, first) {
  srcEl.value = SAMPLES[first];
  fnameEl.value = first + ".exe";
  document.querySelectorAll("[data-sample]").forEach(btn => btn.addEventListener("click", () => {
    srcEl.value = SAMPLES[btn.dataset.sample];
    fnameEl.value = btn.dataset.sample + ".exe";
  }));
}
