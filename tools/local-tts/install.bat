@echo off
cd /d "%~dp0"
echo Pithy local TTS: install
echo.
where py >nul 2>nul
if not errorlevel 1 (
  py -3 install.py
  goto done
)
where python >nul 2>nul
if not errorlevel 1 (
  python install.py
  if not errorlevel 9009 goto done
)
echo.
echo PYTHON NOT FOUND / Python ne naiden.
echo Install Python 3.12 from https://www.python.org/downloads/ - check "Add python.exe to PATH" - then run install.bat again.
:done
echo.
pause
