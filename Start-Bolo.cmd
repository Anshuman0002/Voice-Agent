@echo off
cd /d "%~dp0"
where php >nul 2>nul
if errorlevel 1 goto preview
echo Open http://127.0.0.1:8000 in Chrome for PHP storage.
php -S 127.0.0.1:8000 -t public
goto end
:preview
echo PHP not found. Open http://127.0.0.1:5173 for local SQLite storage.
node preview.mjs
:end
pause

