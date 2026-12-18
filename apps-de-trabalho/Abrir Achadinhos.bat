@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Precisa instalar o Node.js primeiro: https://nodejs.org
  pause
  exit /b
)
start "" http://localhost:3210/achadinhos.html
node servidor-local.js
pause
