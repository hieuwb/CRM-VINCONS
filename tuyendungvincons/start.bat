@echo off
cd /d "%~dp0"
echo Dang mo website TuyenDungVincons...
echo Neu trinh duyet khong tu mo, truy cap: http://localhost:8090
start "" "http://localhost:8090"
node server.js
pause
