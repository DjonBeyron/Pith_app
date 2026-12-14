@echo off
setlocal
cd /d "%~dp0"
set "UV_PYTHON_INSTALL_DIR=%~dp0python"
set "UV_PYTHON_PREFERENCE=only-managed"
set "PY="
if exist "uv\uv.exe" for /f "usebackq delims=" %%P in (`uv\uv.exe python find 3.12`) do set "PY=%%P"
if defined PY (
  "%PY%" install.py --remove
) else (
  py -3 install.py --remove
)
pause
