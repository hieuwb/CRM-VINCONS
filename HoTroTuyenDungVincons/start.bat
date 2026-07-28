@echo off
title HoTroTuyenDungVincons by Phan Minh Hieu
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
set "NODE_PATH=%~dp0..\shared\node_modules"
set "EL=%~dp0..\shared\node_modules\electron\dist\electron.exe"
if exist "%EL%" (
  start "" "%EL%" "%~dp0."
) else (
  echo Lan dau chay: dang cai dat Electron ^(can mang internet^)...
  call npm install
  npx electron .
)
