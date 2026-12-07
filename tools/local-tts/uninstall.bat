@echo off
chcp 65001 >nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\pithy-tts.vbs" 2>nul
taskkill /f /im pythonw.exe >nul 2>nul
echo Пускатель убран из автозапуска и остановлен.
pause
