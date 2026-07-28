@echo off
set ELECTRON_RUN_AS_NODE=
cd /d "%~dp0"
if exist "node_modules\.bin\electron.cmd" (
  call "node_modules\.bin\electron.cmd" .
) else if exist "..\2-nhap-lieu\node_modules\.bin\electron.cmd" (
  call "..\2-nhap-lieu\node_modules\.bin\electron.cmd" .
) else if exist "..\3-cap-ma\node_modules\.bin\electron.cmd" (
  call "..\3-cap-ma\node_modules\.bin\electron.cmd" .
) else (
  npx electron .
)
