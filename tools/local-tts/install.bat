@echo off
setlocal
cd /d "%~dp0"
echo Pithy local TTS: install
echo.
rem Python 3.12 already on this PC - use it
py -3.12 -c "" >nul 2>nul
if not errorlevel 1 (
  py -3.12 install.py
  goto done
)
rem No Python 3.12: get our own copy into this folder (nothing is installed system-wide)
set "UV_PYTHON_INSTALL_DIR=%~dp0python"
set "UV_PYTHON_PREFERENCE=only-managed"
set "UV_CACHE_DIR=%~dp0uv\cache"
set "UVZIP=https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip"
if exist "uv\uv.exe" goto havepm
echo Python 3.12 not found - downloading own copy into this folder. This is done once.
echo [1/2] package tool, about 20 MB...
if not exist uv mkdir uv
curl -L --fail --progress-bar -o "uv\uv.zip" "%UVZIP%"
if not exist "uv\uv.zip" echo curl failed - trying another way, please wait...
if not exist "uv\uv.zip" powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest -Uri '%UVZIP%' -OutFile 'uv\uv.zip'"
if not exist "uv\uv.zip" goto nonet
tar -xf "uv\uv.zip" -C uv 2>nul
if not exist "uv\uv.exe" powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Force 'uv\uv.zip' 'uv'"
del "uv\uv.zip" 2>nul
if not exist "uv\uv.exe" goto nonet
:havepm
echo [2/2] Python 3.12, about 30 MB...
uv\uv.exe python install 3.12
if errorlevel 1 goto nonet
set "PY="
for /f "usebackq delims=" %%P in (`uv\uv.exe python find 3.12`) do set "PY=%%P"
if not defined PY goto nonet
echo Python: %PY%
"%PY%" install.py
goto done
:nonet
echo.
echo DOWNLOAD FAILED / ne udalos skachat Python. Check the internet connection and run install.bat again.
echo If it keeps failing: install Python 3.12 from https://www.python.org/downloads/ - check "Add python.exe to PATH" - then run install.bat again.
echo %date% %time% install.bat: Python 3.12 download failed>> install.log
:done
echo.
pause
