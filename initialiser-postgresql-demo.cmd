@echo off
setlocal
rem --demo ignore les donnees et la connexion de production.
call "%~dp0initialiser-postgresql.cmd" --demo %*
exit /b %ERRORLEVEL%
