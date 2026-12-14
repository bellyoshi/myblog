# runtests.ps1 - tests\ の *.abp をみんなコンパイルして動かす
#   終了コードが 0 なら OK。' Expect: N と書いたテストは N なら OK
#   NG の本数を終了コードにする

$ok = 0
$ng = 0
New-Item -ItemType Directory -Force -Path out | Out-Null

foreach ($src in Get-ChildItem tests\*.abp) {
    $name = $src.Name
    $exe = "out\" + $src.BaseName + ".exe"

    # コンパイル
    $log = & actba64 "tests\$name" -o $exe 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Output "NG  $name  コンパイルできない"
        $log | ForEach-Object { Write-Output "    $_" }
        $ng++
        continue
    }

    # 期待する終了コード（書いていなければ 0）
    $expect = 0
    $m = Select-String -Path $src.FullName -Pattern "^' Expect: (-?\d+)" -Encoding UTF8
    if ($m) { $expect = [int]$m[0].Matches[0].Groups[1].Value }

    # 動かす
    $out = & ".\$exe" 2>&1
    $code = $LASTEXITCODE
    if ($code -eq $expect) {
        Write-Output "OK  $name"
        $ok++
    } else {
        Write-Output "NG  $name  終了コード $code（期待 $expect）"
        $out | ForEach-Object { Write-Output "    $_" }
        $ng++
    }
}

Write-Output "----"
Write-Output "OK $ok 本、NG $ng 本"
exit $ng
