@echo off
chcp 65001 >nul
cd /d %~dp0
where python >nul 2>nul
if errorlevel 1 (
  echo Python не найден. Поставьте Python 3.12 с python.org, при установке отметьте "Add python.exe to PATH", и запустите этот файл снова.
  pause
  exit /b 1
)
set "VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\pithy-tts.vbs"
> "%VBS%" echo CreateObject("WScript.Shell").Run "pythonw ""%~sdp0launcher.py""", 0
wscript "%VBS%"
echo.
echo Готово. Пускатель озвучки запущен и будет включаться вместе с Windows.
echo Дальше всё делается в Pithy: Админка - вкладка "Озвучка ПК" (Chrome на этом компьютере).
echo Если Chrome спросит про доступ к устройствам в локальной сети - разрешите.
echo.
pause
