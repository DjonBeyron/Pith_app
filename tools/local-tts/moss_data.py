"""Наборы фраз для дообучения MOSS-TTS: длинная запись -> короткие фразы с текстом (папка данных MOSS, data/datasets/<имя>/).

Запись распознаётся целиком с временем каждого слова (faster-whisper large-v3-turbo: на видеокарте, не вышло - на процессоре) и режется по паузам и концам
предложений на куски 3-12 секунд. У набора файл clips.json: [{ id, file, seconds, text, skip, src }]; владелец проверяет текст и выключает плохие фразы.
"""
import io
import json
import os
import re
import shutil
import time
from pathlib import Path

import numpy as np
import soundfile as sf

from presets import to16k

ROOT = Path(os.environ.get("PITHY_MOSS_HOME") or ".") / "data" / "datasets"
MIN_S, GOOD_S, MAX_S, PAUSE_S = 1.5, 3.0, 12.0, 0.35
_asr = None


def asr_bytes() -> int:
    """Сколько байт модели распознавания уже на диске (она скачивается при первом разборе записи)."""
    hub = Path(os.environ.get("HF_HOME") or Path.home() / ".cache" / "huggingface") / "hub"
    return sum(f.stat().st_size for d in hub.glob("models--*faster-whisper-large-v3-turbo*") for f in d.rglob("*") if f.is_file() and not f.is_symlink())


def asr(tick=lambda have: None):
    global _asr
    if _asr is None:
        import threading
        done = threading.Event()

        def watch():  # пока модель готовится - раз в секунду сообщаем, сколько её уже на диске: при первом разборе это скачивание ~1,6 ГБ
            while not done.wait(1):
                try:
                    tick(asr_bytes())
                except Exception:
                    pass
        threading.Thread(target=watch, daemon=True).start()
        try:
            _load()
        finally:
            done.set()
    return _asr


def _load():
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        for device, kind in (("cuda", "float16"), ("cpu", "int8")):
            try:
                model = WhisperModel("large-v3-turbo", device=device, compute_type=kind)
                list(model.transcribe(np.zeros(16000, dtype=np.float32))[0])  # проверка, что запускается (на видеокарте может не хватить библиотек CUDA)
                print(f"[набор] распознавание речи: {device}")
                _asr = model
                break
            except Exception as e:
                print(f"[набор] распознавание на {device} не запустилось: {e}")
        if _asr is None:
            raise RuntimeError("распознавание речи не запустилось - смотрите журнал")


def clean(name: str) -> str:
    return re.sub(r"[^a-z0-9_-]+", "-", name.lower()).strip("-")[:40] or "set"


def read(name: str) -> dict:
    f = ROOT / name / "clips.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {"name": name, "clips": []}


def write(name: str, data: dict):
    (ROOT / name).mkdir(parents=True, exist_ok=True)
    (ROOT / name / "clips.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


def pack(words: list) -> list:
    """Слова [(начало, конец, слово)] -> фразы [(начало, конец, текст)]: рвём на паузе или конце предложения, когда набралось 3 с, и принудительно на 12 с."""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        dur = w[1] - cur[0][0]
        gap = words[i + 1][0] - w[1] if i + 1 < len(words) else 9
        if (dur >= GOOD_S and (gap >= PAUSE_S or re.search(r"[.!?…]$", w[2]))) or dur >= MAX_S or gap >= 1.5:
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return [(c[0][0], c[-1][1], " ".join(x[2] for x in c).strip()) for c in out if c[-1][1] - c[0][0] >= MIN_S]


def add_recording(name: str, data: bytes, src: str, lang: str = "", stage=lambda done, total, text, /, **sub: None) -> dict:
    """Запись (wav / mp3 / flac / ogg) -> фразы в набор name (дописываются к уже имеющимся)."""
    name = clean(name)
    stage(0, 3, "разбираю файл записи")
    try:
        samples, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    except Exception:
        raise ValueError("файл не читается: нужен wav, mp3, flac или ogg")
    mono = samples.mean(axis=1)
    t0 = time.time()
    print(f"[набор] «{name}»: запись {len(mono) / sr:.0f} c, готовлю распознавание речи", flush=True)
    stage(1, 3, "готовлю распознавание речи")
    folder = ROOT / name
    folder.mkdir(parents=True, exist_ok=True)
    tmp = folder / "_whole.wav"
    sf.write(tmp, mono, sr)
    try:
        was = asr_bytes()
        model = asr(lambda have: have > was and stage(1, 3, "скачиваю модель распознавания речи (один раз, ~1,6 ГБ)", have=have, total=None, label="Модель распознавания: скачано"))
        print(f"[набор] модель распознавания готова за {time.time() - t0:.1f} c (на диске {asr_bytes() // 1048576} МБ, было {was // 1048576} МБ)", flush=True)
        t1 = time.time()
        stage(1, 3, f"распознаю речь: {len(mono) / sr / 60:.1f} мин записи")
        segments, _ = model.transcribe(to16k(mono, sr), word_timestamps=True, vad_filter=True, language=lang or None)
        words, whole = [], len(mono) / sr
        for s in segments:  # распознавание идёт по ходу перебора: конец очередного куска = сколько записи уже разобрано
            words += [(w.start, w.end, w.word.strip()) for w in (s.words or []) if w.word.strip()]
            stage(1, 3, "распознаю речь", have=round(min(s.end, whole)), total=round(whole))
    finally:
        tmp.unlink(missing_ok=True)
    print(f"[набор] речь распознана за {time.time() - t1:.1f} c, слов {len(words)}", flush=True)
    stage(2, 3, "режу на фразы")
    ds = read(name)
    n = max([int(c["id"]) for c in ds["clips"]] or [0])
    phrases = pack(words)
    for i, (t0, t1, text) in enumerate(phrases):
        a = max(t0 - 0.12, phrases[i - 1][1] if i else 0)        # небольшой запас тишины по краям, но не залезая в соседнюю фразу
        b = min(t1 + 0.18, phrases[i + 1][0] if i + 1 < len(phrases) else len(mono) / sr)
        cut = mono[int(a * sr):int(b * sr)]
        n += 1
        sf.write(folder / f"{n:04d}.wav", cut, sr)
        ds["clips"].append({"id": f"{n:04d}", "file": f"{n:04d}.wav", "seconds": round(len(cut) / sr, 2), "text": text, "skip": False, "src": src})
    write(name, ds)
    stage(3, 3, "готово")
    print(f"[набор] {name}: из «{src}» ({len(mono) / sr / 60:.1f} мин) получилось фраз: {len(phrases)}")
    return summary(name)


def summary(name: str) -> dict:
    clips = read(name)["clips"]
    live = [c for c in clips if not c.get("skip") and c.get("text", "").strip()]
    return {"name": name, "clips": len(live), "all": len(clips), "seconds": round(sum(c["seconds"] for c in live))}


def list_sets() -> list:
    return [summary(f.parent.name) for f in sorted(ROOT.glob("*/clips.json"))]


def edit_clip(name: str, clip_id: str, text=None, skip=None) -> dict:
    ds = read(name)
    clip = next((c for c in ds["clips"] if c["id"] == clip_id), None)
    if clip is None:
        raise FileNotFoundError(clip_id)
    if text is not None:
        clip["text"] = text.strip()
    if skip is not None:
        clip["skip"] = bool(skip)
    write(name, ds)
    return clip


def drop_clips(name: str, src=None, skipped: bool = False, latin: bool = False) -> dict:
    """Удалить фразы пачкой: все из одного загруженного файла (src) и / или все отмеченные «не брать», и / или все с латинскими буквами в тексте
    (владелец 2026-12-16: английские вставки в русском наборе дали дообученной модели акцент). Звук фраз стирается с диска. -> сводка набора."""
    ds = read(name)
    gone = [c for c in ds["clips"] if (src is not None and c.get("src", "") == src) or (skipped and c.get("skip")) or (latin and re.search("[A-Za-z]", c.get("text", "")))]
    for c in gone:
        (ROOT / name / c["file"]).unlink(missing_ok=True)
    ds["clips"] = [c for c in ds["clips"] if c not in gone]
    write(name, ds)
    print(f"[набор] {name}: удалено фраз {len(gone)}, осталось {len(ds['clips'])}", flush=True)
    return {**summary(name), "gone": len(gone)}


def delete_set(name: str):
    shutil.rmtree(ROOT / clean(name), ignore_errors=True)
