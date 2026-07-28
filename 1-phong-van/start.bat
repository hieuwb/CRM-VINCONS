@echo off
title VINCONS - Phong van

cd /d "%~dp0"

set ELECTRON_RUN_AS_NODE=
set "EL=%~dp0..\shared\node_modules\electron\dist\electron.exe"

if exist "%EL%" (
    start "" "%EL%" "%~dp0."
) else (
    echo Lan dau chay: Dang cai dat Electron ^(can Internet^)...
    call npm install
    if errorlevel 1 (
        echo Loi khi cai dat npm.
        pause
        exit /b 1
    )

    call npx electron .
)
