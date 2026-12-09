@echo off
setlocal
rem Demo locale, sans mise a jour ni variables de production.
set "BRUME_HOST=127.0.0.1"
if not defined PORT set "PORT=8081"
call "%~dp0lancer.cmd" --demo --offline %*
exit /b %ERRORLEVEL%
