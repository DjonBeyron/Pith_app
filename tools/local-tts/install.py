"""Установка пускателя озвучки Pithy: автозапуск Windows + запуск сейчас + проверка, что он отвечает. Каждый шаг пишется в окно.

Запускается из install.bat (двойной щелчок). Удаление: uninstall.bat (python install.py --remove).
"""
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
PID = HERE / "launcher.pid"
RUN_KEY, RUN_NAME = r"Software\Microsoft\Windows\CurrentVersion\Run", "PithyLocalTts"
URL = "http://127.0.0.1:8764/status"
WIN = sys.platform == "win32"


def say(text):
    print(text, flush=True)
    try:  # то же - в install.log: вкладка читает его из папки и прикладывает к логу для GitHub, фотографировать окно не нужно
        with (HERE / "install.log").open("a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {text}\n")
    except OSError:
        pass


def pythonw() -> str:
    exe = Path(sys.executable)
    w = exe.with_name("pythonw.exe")
    return str(w if WIN and w.exists() else exe)


DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # мимо системного прокси / VPN: иначе запрос к своему же компьютеру уходит наружу и не доходит
last_error = ""


def alive():
    global last_error
    try:
        with DIRECT.open(URL, timeout=1.5) as r:
            return json.loads(r.read())
    except Exception as e:
        last_error = repr(e)
        return None


def stop_old():
    if PID.exists():
        pid = PID.read_text().strip()
        if pid.isdigit():
            if WIN:
                subprocess.run(["taskkill", "/f", "/t", "/pid", pid], capture_output=True)
            else:
                subprocess.run(["kill", pid], capture_output=True)
        PID.unlink(missing_ok=True)
    if WIN:  # пускатель прежней версии файла launcher.pid не писал - ищем, кто держит порт 8764
        try:
            out = subprocess.run(["netstat", "-ano", "-p", "tcp"], capture_output=True, text=True, errors="replace").stdout
            for line in out.splitlines():
                cols = line.split()
                if len(cols) >= 5 and cols[1].endswith(":8764") and cols[-1].isdigit() and cols[-1] != "0":
                    subprocess.run(["taskkill", "/f", "/t", "/pid", cols[-1]], capture_output=True)
        except Exception as e:
            say(f"   (не смог проверить порт: {e})")
    time.sleep(1)


def autostart(on: bool):
    if not WIN:
        return
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
        if on:
            winreg.SetValueEx(key, RUN_NAME, 0, winreg.REG_SZ, f'"{pythonw()}" "{HERE / "launcher.py"}"')
        else:
            try:
                winreg.DeleteValue(key, RUN_NAME)
            except FileNotFoundError:
                pass
    old = Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs/Startup/pithy-tts.vbs"  # автозапуск прежней версии установщика
    old.unlink(missing_ok=True)


def install():
    say(f"Python {sys.version.split()[0]} ({sys.executable})")
    if sys.version_info >= (3, 13):
        say("Заметка: модель озвучки рассчитана на Python 3.12. Если он тоже установлен, вкладка возьмёт его сама; если шаг «Установить» упадёт - поставьте Python 3.12 (ваш нынешний удалять не нужно).")
    say("1/3 Останавливаю прежний пускатель (если был)...")
    stop_old()
    say("2/3 Добавляю пускатель в автозапуск Windows...")
    autostart(True)
    say("3/3 Запускаю пускатель...")
    flags = 0x00000008 | 0x00000200 if WIN else 0  # отдельный процесс без окна: живёт после закрытия этого окна
    subprocess.Popen([pythonw(), str(HERE / "launcher.py")], cwd=HERE, creationflags=flags, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
    for _ in range(20):
        time.sleep(0.5)
        st = alive()
        if st:
            say("")
            say(f"ГОТОВО: пускатель работает (версия {st.get('launcher')}).")
            say("Теперь откройте Pithy в Chrome на этом компьютере: Админка - вкладка «Озвучка ПК».")
            say("Там появятся кнопки «Установить» и «Запустить». Это окно можно закрыть.")
            say("Если Chrome спросит про доступ к устройствам в локальной сети - разрешите.")
            return 0
    say("")
    say(f"НЕ ПОЛУЧИЛОСЬ: пускатель не отвечает ({last_error}). Последние строки его журнала:")
    log = HERE / "launcher.log"
    say("\n".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-15:]) if log.exists() else "(журнала нет - программа не стартовала; возможно, её блокирует антивирус)")
    say("Вернитесь во вкладку «Озвучка ПК», нажмите «Лог озвучки в GitHub» и напишите «читай» - этот текст уйдёт вместе с логом.")
    return 1


def remove():
    stop_old()
    autostart(False)
    say("Пускатель остановлен и убран из автозапуска.")
    return 0


if __name__ == "__main__":
    try:
        code = remove() if "--remove" in sys.argv else install()
    except Exception as e:
        say(f"ОШИБКА: {e!r}")
        code = 1
    sys.exit(code)
