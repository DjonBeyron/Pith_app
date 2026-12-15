"""Несколько моделей MOSS в памяти сразу: у каждого голоса (пресета) можно указать, какой моделью он говорит (владелец 2026-12-15: «Мия строго на стандартной, Пит - через эпоху 3»).

В описании голоса (voices/<код>.json) поле model: "" - той, с которой запущен сервер; "base" - стандартной; "<имя>/checkpoint-..." - дообученной.
Основная модель - та, с которой запущен сервер; остальные догружаются рядом (каждая около 9 ГБ памяти видеокарты) и остаются до остановки сервера.
Кодек звука у всех моделей один - второй раз он не загружается. Модели, которыми больше не говорит ни один голос, выгружаются при следующей догрузке.
"""
import re
import threading
import time
from pathlib import Path

import presets as voices
from moss_engine import Engine

NAME = lambda rel: f"дообученная {rel}" if rel else "стандартная"  # noqa: E731


class Pool:
    def __init__(self, home: str, main_rel: str, main):
        self.home, self.main_rel, self.main = Path(home), main_rel, main
        self.extra = {}  # путь модели ("" - стандартная) -> Engine
        self.load = {"state": "idle", "text": "", "error": ""}  # ход догрузки - для вкладки
        self.lock = threading.Lock()

    def want(self, voice: str) -> str:
        """Какой моделью говорит голос -> её путь ("" - стандартная)."""
        try:
            m = voices.meta(voice).get("model", "")
        except Exception:
            m = ""
        return self.main_rel if not m else "" if m == "base" else m

    def loaded(self) -> list:
        return [NAME(self.main_rel)] + [NAME(r) for r in self.extra]

    def _drop_unused(self, keep: str):
        used = {self.want(v["code"]) for v in voices.list_voices()} | {keep}
        for rel in [r for r in self.extra if r not in used]:
            del self.extra[rel]
            print(f"[модели] выгружена {NAME(rel)}: ею больше не говорит ни один голос", flush=True)
        try:
            import torch
            torch.cuda.empty_cache()
        except Exception:
            pass

    def get(self, voice: str, gpu):
        """Движок для голоса; нужной модели в памяти нет - догружаем (около минуты)."""
        rel = self.want(voice)
        if rel == self.main_rel:
            return self.main
        with self.lock:
            if rel not in self.extra:
                path = self.home / "data" / "models" / rel
                if rel and (not re.fullmatch(r"[a-z0-9_-]+/checkpoint-[a-z0-9-]+", rel) or not (path / "config.json").exists()):
                    raise FileNotFoundError(f"у голоса «{voice}» выбрана модель {rel}, а её больше нет - выберите другую в «Голосах»")
                self.load.update(state="run", text=f"загружаю в видеокарту ещё одну модель - {NAME(rel)} (ею говорит голос «{voice}»)", error="", at=time.time())
                print(f"@этап 3/5 {self.load['text']}", flush=True)
                t = time.time()
                try:
                    with gpu:
                        self._drop_unused(rel)
                        eng = Engine(str(path) if rel else "", processor=self.main.processor, stage=False)
                        eng.prime(voice)
                    self.extra[rel] = eng
                    self.load.update(state="idle", text="")
                    print(f"[модели] {NAME(rel)} загружена за {time.time() - t:.0f} c; в памяти: {', '.join(self.loaded())}", flush=True)
                except Exception as e:
                    self.load.update(state="fail", text="", error=f"не получилось загрузить вторую модель ({NAME(rel)}): {e}")
                    print(f"[модели] ОШИБКА загрузки {NAME(rel)}: {e!r}", flush=True)
                    raise RuntimeError(self.load["error"])
            return self.extra[rel]

    def preload(self, gpu):
        """При запуске и после смены модели у голоса: всё, чем говорят голоса, - в память заранее, чтобы первая реплика не ждала минуту."""
        for v in voices.list_voices():
            try:
                self.get(v["code"], gpu)
            except Exception as e:
                print(f"[модели] голос «{v['title']}»: {e}", flush=True)
