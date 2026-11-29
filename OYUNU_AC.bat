@echo off
cd /d "%~dp0"
start "" /b node start-game.mjs
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:4173/"
