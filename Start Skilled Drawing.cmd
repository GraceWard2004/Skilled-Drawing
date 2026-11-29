@echo off
rem Double-click to start Skilled Drawing on this computer; your browser opens by itself.
rem Close this window (or press Ctrl+C) to stop it. Nothing needs installing besides Node.js.
title Skilled Drawing
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 or newer from https://nodejs.org and try again.
  pause
  exit /b 1
)
node server\start.mjs
echo.
echo Skilled Drawing has stopped. You can close this window.
pause
