@echo off
title VINCONS - Cap ma
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
set "EL=%~dp0node_modules\electron\dist\electron.exe"
if exist "%EL%" (
  start "" "%EL%" "%~dp0."
  exit /b
)
echo Lan dau chay: dang cai dat Electron (can mang internet)...
call npm install
npx electron .
