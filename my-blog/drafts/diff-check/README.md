# ActiveBasic 4.24 でビルドして確かめるもの

違い講座の「細かい違い」を、実際にビルドして確かめるためのソースです。
ソースはすべて半角英数字だけなので、Shift_JIS に保存し直さなくても ActiveBasic で開けます。

- ActBa64: Ver0.2.9 で動かした結果（2026-12-10）
- AB4.24（CLI）: `BasicCompiler.exe src.abp out.exe /console` をシェルから動かした結果（2026-12-10）。この CLI はエラーの文面が見えず、ときどき何もしていないのに落ちる（同じソースでも、通る回と落ちる回がある）。そのため、エラーの文面と CLI で分からないものは IDE で確かめる
- 🧑 の欄は ProjectEditor でビルドした結果（2026-12-10、人間がビルド）。これで全部そろった

| ファイル | 確かめること | ActBa64 | AB4.24（CLI） | 🧑 IDE で |
|---|---|---|---|---|
| `c01_hello.abp` | `#console` 無しの `Print` はどこに出るか | コンソールに `Hello World` | exe ができない（`/console` を付けても付けなくても、6 回ずつ） | `c01_hello.abp(1) - "Print" 無効な識別子です` |
| `c02_recursive_include/main.abp` | a.sbp と b.sbp がお互いを `#include` | `a.sbp` `b.sbp` と出る | 6 回とも 1 秒ほどで落ちて exe ができない（比べるための「お互いを読まない」ソースは通る） | 「準備中」で固まる |
| `c03_include_twice.abp` | 同じファイルを 2 回 `#include` | `included` 1 回、`end` | `included` `included` `end`（2 回展開） | ― |
| `c04_int64.abp` | `Int64` の最大値、Double へ `-3000000000` / `-2147483648` | `9223372036854775807` `-3000000000` `-2147483648` | `9.22337203685478e+018` `1294967296` `2147483648` | ― |
| `c05_const_twice.abp` | 同じ値の `Const` を 2 回 | `5` | exe ができない | `c05_const_twice.abp(3) - "N" はすでに定義されています` |
| `c06_function_no_as.abp` | `Function` の `As` を省く | 警告を出して `1.5` | 警告なしで `1.5` | ― |
| `c07_unused_error.abp` | 呼ばれない `Sub` の中に未定義の名前 | `ok` | `ok`（**同じ**。違いではない） | ― |
| `c08_cdecl.abp` | 自分の `Function` に `cdecl` | `42` | 6 回とも exe ができない | `c08_cdecl.abp(2) - 文法が間違っています`<br>`c08_cdecl.abp(5) - "Twice(21)" 無効な識別子です` |
| `c09_virtual.abp` | 中身のある `Virtual` と `Override` | `Nya` | 6 回とも exe ができない | `c09_virtual.abp(5) - 文法が間違っています`<br>`c09_virtual.abp(5) - "" 無効な識別子です`<br>`c09_virtual.abp(12) - 文法が間違っています` |
