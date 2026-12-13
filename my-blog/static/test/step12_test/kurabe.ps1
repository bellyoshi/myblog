# kurabe.ps1 - fizz.exe の出力を expect.txt と 1 行ずつくらべる
$got = @(.\fizz.exe)
$want = @(Get-Content expect.txt)
$ng = 0
$n = [Math]::Max($got.Count, $want.Count)
for ($i = 0; $i -lt $n; $i++) {
    if ($got[$i] -ne $want[$i]) {
        Write-Output ("NG: {0} 行目  期待 「{1}」  実際 「{2}」" -f ($i + 1), $want[$i], $got[$i])
        $ng++
    }
}
if ($ng -eq 0) { Write-Output ("OK: {0} 行" -f $n) }
exit $ng
