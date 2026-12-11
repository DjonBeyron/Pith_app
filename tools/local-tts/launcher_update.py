"""Обновление программы озвучки прямо из вкладки «Озвучка ПК» (часть пускателя): скачивать архив и запускать install.bat больше не нужно.

Вкладка присылает свежие файлы программы (они вшиты в приложение) -> пускатель кладёт их в отдельную папку и проверяет, что новая версия вообще запускается ->
заменяет свои файлы (прежние - в update-prev/) -> запускает нового себя и завершается. Данные (голоса, окружения, модели, папка MOSS) не трогаются.
Команда принимается только с адресов самого Pithy (проверка адреса сайта - в launcher.py).
"""
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

NAME = re.compile(r"^[A-Za-z0-9_]+\.(py|txt|bat|md)$")  # только файлы программы прямо в её папке: никаких путей и вложенных папок
MAX = 2_000_000
WIN = sys.platform == "win32"


def check(files):
    if not isinstance(files, dict) or "launcher.py" not in files:
        raise RuntimeError("в обновлении нет launcher.py")
    for name, text in files.items():
        if not NAME.match(str(name)) or not isinstance(text, str) or not text.strip() or len(text) > MAX:
            raise RuntimeError(f"файл «{name}» не принят")


def apply(here: Path, files: dict, log) -> int:
    """Новые файлы -> проверка запуском -> замена. Проверка не прошла - прежняя программа остаётся как была."""
    check(files)
    new, prev = here / "update-new", here / "update-prev"
    shutil.rmtree(new, ignore_errors=True)
    new.mkdir()
    try:
        for name, text in files.items():
            (new / name).write_bytes(text.encode("utf-8"))
        py = sys.executable.replace("pythonw", "python")
        test = subprocess.run([py, "-c", "import launcher, install, moss_install"], cwd=new, capture_output=True, text=True, errors="replace", timeout=90,
                              creationflags=0x08000000 if WIN else 0, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
        if test.returncode != 0:
            raise RuntimeError("новая версия не запускается, оставляю прежнюю: " + (test.stderr or test.stdout).strip()[-400:])
        prev.mkdir(exist_ok=True)
        for name in files:
            if (here / name).exists():
                shutil.copy2(here / name, prev / name)
            os.replace(new / name, here / name)
    finally:
        shutil.rmtree(new, ignore_errors=True)
    log(f"[обновление] заменено файлов: {len(files)} (прежние - в update-prev)")
    return len(files)


def restart(here: Path, args: list, before, log):
    """Запустить нового себя и завершиться; чуть позже - чтобы ответ вкладке успел уйти. before() - остановить серверы озвучки (иначе останутся без присмотра)."""
    def go():
        time.sleep(0.7)
        try:
            before()
        except Exception as e:
            log(f"[обновление] серверы остановить не удалось: {e}")
        log(f"[обновление] перезапускаюсь {' '.join(args)}")
        extra = {"creationflags": 0x00000008 | 0x00000200} if WIN else {"start_new_session": True}
        subprocess.Popen([sys.executable, str(here / "launcher.py"), *args], cwd=here, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True, **extra)
        os._exit(0)
    threading.Thread(target=go, daemon=True).start()
