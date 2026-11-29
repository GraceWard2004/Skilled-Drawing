@echo off
rem Double-click to start Skilled Drawing so that a phone or tablet on the same Wi-Fi can open it too.
rem Close this window (or press Ctrl+C) to stop it. Nothing needs installing besides Node.js.
title Skilled Drawing (also on this Wi-Fi)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 or newer from https://nodejs.org and try again.
  pause
  exit /b 1
)
node server\start.mjs --wifi
echo.
echo Skilled Drawing has stopped. You can close this window.
pause
