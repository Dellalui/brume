@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node >nul 2>nul
if errorlevel 1 (
  echo ECHEC - Node.js 24 LTS est requis : https://nodejs.org/
  set "rc=1"
  goto end
)
node scripts\postgres-init.mjs %*
set "rc=%ERRORLEVEL%"
:end
popd
if not "%rc%"=="0" echo Initialisation interrompue. Aucune campagne SQLite n'a ete modifiee.
if not defined CI pause
exit /b %rc%
