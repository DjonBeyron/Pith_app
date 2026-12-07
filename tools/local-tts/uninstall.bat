@echo off
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 install.py --remove
) else (
  python install.py --remove
)
pause
