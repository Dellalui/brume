@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 LTS est requis : https://nodejs.org/
  set "rc=1"
  goto end
)
node scripts\launch.mjs %*
set "rc=%ERRORLEVEL%"
:end
popd
if not "%rc%"=="0" if not defined CI pause
exit /b %rc%
