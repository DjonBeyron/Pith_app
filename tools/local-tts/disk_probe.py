"""Проба скорости диска при запуске сервера озвучки (только стандартная библиотека - вызывается до загрузки PyTorch).

Журнал владельца 2026-12-16: запуск MOSS идёт 6 минут, из них 2,5 минуты - просто чтение библиотек с диска, а 9 ГБ модели читаются 70 с (около 130 МБ/с - скорость обычного
жёсткого диска или диска под проверкой антивируса). Чтобы не гадать, меряем: читаем кусок самого большого файла модели и пишем скорость в журнал.
"""
import os
import time
from pathlib import Path


def probe(folder, size_mb: int = 256) -> float | None:
    """-> МБ/с чтения самого большого файла в папке (None - мерить нечего). Файл, уже лежащий в памяти Windows, читается за доли секунды - тогда число огромное, это нормально."""
    try:
        big = max((p for p in Path(folder).rglob("*") if p.is_file()), key=lambda p: p.stat().st_size, default=None)
        if big is None or big.stat().st_size < 64 * 1048576:
            return None
        want, got, t = min(size_mb * 1048576, big.stat().st_size), 0, time.time()
        with open(big, "rb", buffering=0) as f:
            f.seek(max(0, (big.stat().st_size - want) // 2))  # из середины: начало файла могли читать недавно
            while got < want:
                chunk = f.read(min(8 * 1048576, want - got))
                if not chunk:
                    break
                got += len(chunk)
        return got / 1048576 / max(time.time() - t, 1e-3)
    except OSError:
        return None


def report(folder):
    speed = probe(folder)
    if speed is None:
        return
    print(f"[система] диск с моделью: {speed:.0f} МБ/с (проба {os.path.basename(str(folder))})", flush=True)
    if speed < 300:
        print("[система] ДИСК МЕДЛЕННЫЙ: библиотеки и 9 ГБ модели читаются с него минутами. Быстрее будет, если папка MOSS лежит на SSD (лучше NVMe) "
              "и добавлена в исключения антивируса (Защитник Windows проверяет каждый файл при чтении).", flush=True)
