@echo off
cd /d "%~dp0"
set AB=C:\Users\bellm\source\repos\ActBa64\release\actba64.exe
for %%f in (*.abp) do (
  "%AB%" "%%f" -o "%%~nf.exe" > "%%~nf.compile.txt" 2>&1
  if exist "%%~nf.exe" "%%~nf.exe" > "%%~nf.out.txt" 2>&1
)
echo done> done.txt
