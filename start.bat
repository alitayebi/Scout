@echo off
chcp 65001 >nul
title Scout - Bazbini Sari Makan-ha
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://127.0.0.1:8123/index.html
  python -m http.server 8123 --bind 127.0.0.1
) else (
  start "" "%~dp0index.html"
)
