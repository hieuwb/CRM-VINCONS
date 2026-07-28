@echo off
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*tuyendungvincons*server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Da tat server TuyenDungVincons neu dang chay.
pause
