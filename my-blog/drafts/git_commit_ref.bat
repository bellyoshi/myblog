@echo off
cd /d "%~dp0\.."
set LOG=drafts\git_commit_log.txt
echo [branch before] > %LOG%
git rev-parse --abbrev-ref HEAD >> %LOG% 2>&1
for /f %%b in ('git rev-parse --abbrev-ref HEAD') do set BR=%%b
for /f "tokens=*" %%d in ('git symbolic-ref --short refs/remotes/origin/HEAD 2^>nul') do set DEF=%%d
echo [origin HEAD] %DEF% >> %LOG%
set ISDEF=0
if "%BR%"=="main" set ISDEF=1
if "%BR%"=="master" set ISDEF=1
if "origin/%BR%"=="%DEF%" set ISDEF=1
if "%ISDEF%"=="1" (
  git switch actba64-reference >> %LOG% 2>&1 || git switch -c actba64-reference >> %LOG% 2>&1
)
echo [branch now] >> %LOG%
git rev-parse --abbrev-ref HEAD >> %LOG% 2>&1
git add static/ref drafts/ref-commands.md drafts/actba64-bugs.md drafts/reftest/*.abp drafts/reftest/run.bat >> %LOG% 2>&1
echo [staged] >> %LOG%
git diff --cached --stat >> %LOG% 2>&1
git -c core.quotepath=false commit -F drafts\git_commit_msg.txt >> %LOG% 2>&1
echo [after] >> %LOG%
git log -1 --oneline >> %LOG% 2>&1
git status --short >> %LOG% 2>&1
echo done>> %LOG%
