"""Пресеты голосов локальной озвучки: папка voices/, у голоса три файла - <код>.wav (образец), <код>.txt (текст образца), <код>.json (название).

Создать голос из записи: берём кусок файла (по умолчанию первые 18 секунд), текст - тот, что прислали, иначе распознаём сами (faster-whisper).
"""
import io
import json
import re
import shutil
import time

import numpy as np
import soundfile as sf

from engine import VOICES

_whisper = None


def whisper():
    """Распознавание речи на процессоре (маленькая модель, ~0.5 ГБ, скачивается при первом вызове). Нет библиотеки - None."""
    global _whisper
    if _whisper is None:
        try:
            from faster_whisper import WhisperModel
            _whisper = WhisperModel("small", device="cpu", compute_type="int8")
        except Exception as e:
            print(f"[whisper] недоступен: {e}")
            _whisper = False
    return _whisper or None


def to16k(samples: np.ndarray, sr: int) -> np.ndarray:
    """Звук -> моно 16 кГц float32, как ждёт распознаватель. Отдаём ему готовый массив, а не файл: разбор файла (PyAV) в свежих версиях падает
    «open() got an unexpected keyword argument 'metadata_errors'» (лог владельца 2026-12-14: тайминги слов не получались ни у одной реплики)."""
    x = np.asarray(samples, dtype=np.float32)
    x = x.mean(axis=1) if x.ndim == 2 else x
    if sr == 16000:
        return x
    try:
        from math import gcd
        from scipy.signal import resample_poly
        g = gcd(16000, int(sr))
        return resample_poly(x, 16000 // g, int(sr) // g).astype(np.float32)
    except Exception:
        n = int(len(x) * 16000 / sr)
        return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def words_of(samples: np.ndarray, sr: int, language: str) -> list:
    """Тайминги слов готовой реплики - той же формы, что у ElevenLabs: [{ w, t, e }] в секундах. Не вышло - пустой список."""
    model = whisper()
    if not model:
        return []
    try:
        segments, _ = model.transcribe(to16k(samples, sr), word_timestamps=True, language="ru" if language == "Russian" else "en")
        return [{"w": w.word.strip(), "t": round(w.start, 3), "e": round(w.end, 3)} for s in segments for w in s.words if w.word.strip()]
    except Exception as e:
        print(f"[whisper] тайминги не получились: {e}")
        return []


def transcribe(path) -> str:
    model = whisper()
    if not model:
        return ""
    segments, _ = model.transcribe(str(path))
    return " ".join(s.text.strip() for s in segments).strip()


def meta(code: str) -> dict:
    wav, js = VOICES / f"{code}.wav", VOICES / f"{code}.json"
    info = json.loads(js.read_text(encoding="utf-8")) if js.exists() else {}
    txt = VOICES / f"{code}.txt"
    text = txt.read_text(encoding="utf-8").strip() if txt.exists() else ""
    return {"code": code, "title": info.get("title") or code, "seconds": round(sf.info(str(wav)).duration, 1), "text": text,
            "source": info.get("source", "файл"), "created": info.get("created", ""), "model": info.get("model", "")}


def list_voices() -> list:
    return [meta(p.stem) for p in sorted(VOICES.glob("*.wav"))]


def new_code(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:24] or "voice"
    if not re.search("[a-z]", base):  # название русское - код «voice», «voice-1»
        base = f"voice-{base}" if base != "voice" else base
    code, n = base, 1
    while (VOICES / f"{code}.wav").exists():
        n += 1
        code = f"{base}-{n}"
    return code


def save_voice(samples: np.ndarray, sr: int, title: str, text: str, source: str, code: str = "") -> dict:
    VOICES.mkdir(exist_ok=True)
    code = code or new_code(title)
    sf.write(VOICES / f"{code}.wav", samples, sr)
    (VOICES / f"{code}.txt").write_text(text, encoding="utf-8")
    (VOICES / f"{code}.json").write_text(json.dumps({"title": title, "source": source, "created": time.strftime("%Y-%m-%d %H:%M")}, ensure_ascii=False), encoding="utf-8")
    return meta(code)


def voice_from_file(data: bytes, title: str, text: str = "", start: float = 0, seconds: float = 18, stage=lambda n, text: None) -> dict:
    """Запись (wav / mp3 / flac / ogg) -> пресет. Берём кусок [start, start + seconds], моно. stage(n, text) - сообщить этап (для полосы хода во вкладке)."""
    stage(1, "разбираю файл записи")
    try:
        samples, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    except Exception:
        raise ValueError("файл не читается: нужен wav, mp3, flac или ogg (m4a / aac из телефона сначала сохраните как mp3 или wav)")
    stage(2, "вырезаю кусок")
    mono = samples.mean(axis=1)
    cut = mono[int(start * sr):int((start + max(seconds, 3)) * sr)]  # длину задаёт вкладка (по длине выбранной записи); потолка 30 с больше нет
    if len(cut) < 3 * sr:
        raise ValueError(f"в выбранном куске меньше 3 секунд звука (в записи {len(mono) / sr:.0f} с, кусок с {start:.0f}-й секунды)")
    try:  # паузы между дублями в образце модель копирует в свою речь («втыкается» у знаков препинания, владелец 2026-12-14) - сжимаем их до 0,4 с ещё в образце
        from polish import squeeze
        cut, gone = squeeze(cut, sr, 0.4)
        if gone >= 0.5:
            print(f"[голос] из образца убрано {gone:.1f} c пауз, осталось {len(cut) / sr:.1f} c")
    except Exception as e:
        print(f"[голос] паузы в образце сжать не удалось: {e!r}")
    info = save_voice(cut, sr, title, text.strip(), "запись")
    if not info["text"]:  # текст не дали - распознаём сами
        stage(3, "распознаю текст образца (в первый раз скачивается модель распознавания, ~0,5 ГБ)")
        heard = transcribe(VOICES / f"{info['code']}.wav")
        (VOICES / f"{info['code']}.txt").write_text(heard, encoding="utf-8")
        info = meta(info["code"])
    stage(4, "готово")
    return info


def edit_voice(code: str, title=None, text=None, model=None) -> dict:
    """model (только MOSS, moss_pool.py) - какой моделью говорит голос: "" - той, что запущена, "base" - стандартной, иначе путь дообученной."""
    if not (VOICES / f"{code}.wav").exists():
        raise FileNotFoundError(code)
    if text is not None:
        (VOICES / f"{code}.txt").write_text(text.strip(), encoding="utf-8")
    if title or model is not None:
        js = VOICES / f"{code}.json"
        info = json.loads(js.read_text(encoding="utf-8")) if js.exists() else {}
        js.write_text(json.dumps({**info, **({"title": title.strip()} if title else {}), **({"model": model} if model is not None else {})}, ensure_ascii=False), encoding="utf-8")
    return meta(code)


def roles() -> dict:
    """Кто какой голос: { "pit": код, "mia": код }. Лежит на ПК (voices/roles.json), а не в браузере: выбор не теряется при смене браузера или адреса сайта."""
    try:
        return {k: v for k, v in json.loads((VOICES / "roles.json").read_text(encoding="utf-8")).items() if k in ("pit", "mia") and isinstance(v, str)}
    except Exception:
        return {}


def set_role(who: str, code: str) -> dict:
    """Назначить голос Питу / Мии. Копия образца кладётся в voices/_roles/ (владелец 2026-12-15: «я уже терял последний выбранный голос»): её не трогает ни вкладка, ни генерация вариантов."""
    if who not in ("pit", "mia") or not (VOICES / f"{code}.wav").exists():
        raise FileNotFoundError(code)
    keep = VOICES / "_roles"
    keep.mkdir(exist_ok=True)
    for ext in ("wav", "txt", "json"):
        if (VOICES / f"{code}.{ext}").exists():
            shutil.copy2(VOICES / f"{code}.{ext}", keep / f"{who}-{code}.{ext}")
    now = {**roles(), who: code}
    tmp = VOICES / "roles.tmp"
    tmp.write_text(json.dumps(now, ensure_ascii=False), encoding="utf-8")
    tmp.replace(VOICES / "roles.json")  # запись целиком или никак: оборванная запись не испортит файл
    print(f"[голоса] {'Пит' if who == 'pit' else 'Мия'} теперь говорит голосом «{code}» (копия образца - voices/_roles/{who}-{code}.wav)", flush=True)
    return now


def delete_voice(code: str):
    who = [k for k, v in roles().items() if v == code]
    if who:  # голос Пита / Мии удалить нельзя: сначала назначьте персонажу другой
        raise PermissionError("это голос " + " и ".join("Пита" if k == "pit" else "Мии" for k in who) + " - сначала назначьте персонажу другой голос")
    for ext in ("wav", "txt", "json"):
        (VOICES / f"{code}.{ext}").unlink(missing_ok=True)
