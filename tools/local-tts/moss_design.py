"""«Придумать голос» для MOSS-TTS - без записи и без дообучения (владелец 2026-12-14: голос Мии).

Модель озвучивает пробную фразу БЕЗ образца: каждый раз выходит новый случайный голос. Описание уходит модели подсказкой (поле instruction) - этой модели
оно может помочь, а может и нет, поэтому главный способ отбора - много вариантов и фильтр по высоте голоса. Каждый вариант сохраняется пресетом:
его звук и становится образцом, по которому модель потом говорит этим голосом в уроках.
"""
import threading

import numpy as np
from fastapi import HTTPException
from pydantic import BaseModel

job = {"state": "idle"}  # { state: run|done|fail, done, total, text, error, codes }
PITCH = {"high": (165, 400), "low": (60, 165)}  # Гц: высокий (обычно женский) и низкий (обычно мужской) голос


class Design(BaseModel):
    title: str = "Мия"
    instruct: str = ""
    sample: str = "Hi! Welcome to Mikafe. A pizza for you? We have cheese and pepperoni. Small or large? Anything else, or is that all for today?"
    count: int = 4
    temperature: float = 1.7
    top_p: float = 0.8
    top_k: int = 25
    pitch: str = "high"  # high | low | any


def pitch_hz(samples: np.ndarray, sr: int):
    """Высота голоса: медиана основного тона по звонким кускам (автокорреляция, 60-400 Гц). Речи не нашлось - None."""
    step = max(1, sr // 8000)
    x = np.asarray(samples, dtype=np.float32)
    x = x[:len(x) // step * step].reshape(-1, step).mean(axis=1)
    rate, win = sr / step, int(sr / step * 0.04)
    lo, hi, found = int(rate / 400), int(rate / 60), []
    loud = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
    for a in range(0, len(x) - win, win // 2):
        f = x[a:a + win] - x[a:a + win].mean()
        if np.sqrt(np.mean(f ** 2)) < loud * 0.5:
            continue
        ac = np.fft.irfft(np.abs(np.fft.rfft(f, 2 * win)) ** 2)[:win]
        lag = lo + int(np.argmax(ac[lo:hi]))
        if ac[0] > 0 and ac[lag] / ac[0] > 0.45:
            found.append(rate / lag)
    return round(float(np.median(found))) if len(found) >= 5 else None


def run(d: Design, engine, gpu, voices, squeeze, polish):
    style = {"audio_temperature": min(max(d.temperature, 0.8), 2.4), "audio_top_p": min(max(d.top_p, 0.3), 1.0), "audio_top_k": min(max(d.top_k, 5), 100)}
    want = PITCH.get(d.pitch)
    try:
        for i in range(d.count):
            for attempt in range(1, 5):
                job.update(done=i, text=f"вариант {i + 1} из {d.count}" + (f", попытка {attempt} (прошлый не подошёл по высоте голоса или вышел слишком коротким)" if attempt > 1 else ""))
                with gpu:
                    audio, sr = engine.speak(d.sample, None, style, d.instruct.strip() or None)
                audio, _ = squeeze(audio, sr, 0.4)
                hz = pitch_hz(audio, sr)
                fits = len(audio) >= 3 * sr and (not want or hz is None or want[0] <= hz < want[1])
                print(f"[придумать голос] вариант {i + 1}, попытка {attempt}: {len(audio) / sr:.1f} c, высота {hz} Гц - {'беру' if fits or attempt == 4 else 'не подошёл'}", flush=True)
                if fits or attempt == 4:
                    break
            note = f"придуман MOSS · высота {hz or '?'} Гц · живость {style['audio_temperature']}, разброс {style['audio_top_p']}" + (f" · {d.instruct.strip()[:120]}" if d.instruct.strip() else "")
            job["codes"].append(voices.save_voice(polish(audio, sr, 0.0, True), sr, f"{d.title.strip() or 'Голос'} {i + 1}", d.sample, note)["code"])
        job.update(state="done", done=d.count, text="готово")
    except Exception as e:
        print(f"[придумать голос] ОШИБКА: {e!r}", flush=True)
        job.update(state="fail", error=str(e))


def attach(app, get_engine, gpu, voices, squeeze, polish):
    @app.post("/design")
    def design(d: Design):
        if job.get("state") == "run":
            raise HTTPException(409, "уже придумываю голос - дождитесь")
        if not d.sample.strip():
            raise HTTPException(400, "нужна пробная фраза")
        d.count = min(max(d.count, 1), 8)
        job.clear()
        job.update(state="run", done=0, total=d.count, text="", error="", codes=[])
        threading.Thread(target=run, args=(d, get_engine(), gpu, voices, squeeze, polish), daemon=True).start()
        return job
