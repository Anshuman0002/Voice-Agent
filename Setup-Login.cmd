@echo off
setlocal
cd /d "%~dp0"
title Bolo - Login setup
powershell.exe -NoProfile -File "%~dp0Setup-Login.ps1"
if errorlevel 1 echo Setup stopped. Check the message above.
echo.
pause
