@echo off
rem Double-click this file, or run it from a terminal: it runs setup.ps1 with PowerShell. See SETUP.md.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
echo.
pause
