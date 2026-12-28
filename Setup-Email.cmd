@echo off
setlocal
cd /d "%~dp0"
title Bolo - Email setup
powershell.exe -NoProfile -File "%~dp0Setup-Login.ps1" -EmailOnly
if errorlevel 1 echo Setup stopped. Check the message above.
pause
