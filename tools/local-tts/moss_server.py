"""Сервер озвучки MOSS-TTS (второй движок Pithy, порт 8766). Запускается пускателем (moss_ctl.py) из окружения в папке MOSS.

Адреса те же, что у сервера Qwen (server.py), поэтому вкладка и редакторы работают с ним теми же запросами: /health, /voices (пресеты), /tts.
Сверх того - наборы фраз для дообучения: /datasets (moss_data.py). Само дообучение запускает пускатель отдельным процессом (moss_train.py).
"""
import argparse
import base64
import os
import re
import threading
import time
from pathlib import Path

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

ap = argparse.ArgumentParser()
ap.add_argument("--home", required=True)
ap.add_argument("--port", type=int, default=8766)
ap.add_argument("--model", default="")
args = ap.parse_args()
print("@этап 1/5 загружаю библиотеки (PyTorch и остальное)", flush=True)
T0 = time.time()
__import__("disk_probe").report(Path(args.home) / "hf" / "hub")
# Всё нужное уже скачано (отметку ставит прошлый удачный запуск) - не ходим в интернет за проверкой обновлений: при медленной связи с Hugging Face каждая проверка ждёт секунды.
OFFLINE_OK = Path(args.home) / "offline-ok"
if OFFLINE_OK.exists():
    os.environ["HF_HUB_OFFLINE"] = "1"
os.environ.setdefault("PITHY_MOSS_HOME", args.home)
os.environ.setdefault("PITHY_VOICES", str(Path(args.home) / "data" / "voices"))

import align  # noqa: E402  (после переменных окружения: от них зависит, где лежат голоса)
import moss_data as data  # noqa: E402
import moss_design  # noqa: E402
import presets as voices  # noqa: E402
from engine import VOICES, encode  # noqa: E402
from moss_ctl import ORIGIN  # noqa: E402
from moss_engine import BASE, Engine, lang_of  # noqa: E402
from moss_pool import Pool  # noqa: E402
from polish import polish, squeeze, trim_tail  # noqa: E402

app = FastAPI()
try:
    app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN.pattern, allow_methods=["*"], allow_headers=["*"], allow_private_network=True)
    app.build_middleware_stack()
except TypeError:  # старая Starlette параметра allow_private_network не знает - заголовок ставит guard ниже
    app.user_middleware.clear()
    app.middleware_stack = None
    app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN.pattern, allow_methods=["*"], allow_headers=["*"])
engine = None
pool = None  # модели в памяти: основная и те, что выбраны у голосов (moss_pool.py)
gpu = threading.Lock()
make = {"state": "idle"}  # «голос из записи»
cut = {"state": "idle"}   # «запись -> набор фраз»
code_of = lambda s: re.sub(r"[^a-z0-9_-]", "", s)  # noqa: E731


@app.middleware("http")
async def guard(request: Request, call_next):
    origin = request.headers.get("origin", "")
    if origin and not ORIGIN.match(origin):
        return JSONResponse({"detail": "этому сайту нельзя"}, status_code=403)
    resp = await call_next(request)
    resp.headers["Access-Control-Allow-Private-Network"] = "true"
    return resp


class Say(BaseModel):
    text: str
    voice: str = "pit"
    timings: bool = True
    temperature: float | None = None  # живость (у модели 1.7)
    top_p: float | None = None
    top_k: int | None = None
    repetition_penalty: float | None = None
    bright: float = 0.0
    pause: float = 0.3  # паузы длиннее - сжимаются до этой длины (polish.squeeze); 0 - не трогать
    loud: bool = True


class Edit(BaseModel):
    title: str | None = None
    text: str | None = None
    role: str | None = None  # "pit" | "mia" - сделать этот голос голосом персонажа (хранится на ПК, voices/roles.json)
    model: str | None = None  # какой моделью говорит голос: "" - запущенной, "base" - стандартной, "<имя>/checkpoint-..." - дообученной


class ClipDrop(BaseModel):
    src: str | None = None  # удалить все фразы из этого загруженного файла
    skipped: bool = False   # удалить все отмеченные «не брать»
    latin: bool = False     # удалить все фразы с латинскими буквами (английские слова)


class ClipEdit(BaseModel):
    text: str | None = None
    skip: bool | None = None


moss_design.attach(app, lambda: (pool.extra.get("") if pool else None) or engine, gpu, voices, squeeze, polish)  # POST /design - «придумать голос» без записи


@app.get("/health")
def health():
    tuned = Path(engine.name).parent.name + "/" + Path(engine.name).name if args.model else ""
    return {"ok": True, "engine": "MOSS-TTS v1.5 (4 млрд)" + (f", дообучена: {tuned}" if tuned else ""), "device": engine.device, "voices": [v["code"] for v in voices.list_voices()],
            "busy": gpu.locked(), "model": tuned, "models": pool.loaded() if pool else []}


@app.get("/voices")
def get_voices():
    return {"voices": voices.list_voices(), "roles": voices.roles(), "job": moss_design.job, "make": make, "load": pool.load if pool else None}


@app.get("/voices/{code}/audio")
def voice_audio(code: str):
    path = VOICES / f"{code_of(code)}.wav"
    if not path.exists():
        raise HTTPException(404, "нет такого голоса")
    return FileResponse(path, media_type="audio/wav")


@app.post("/voices")
async def create_voice(request: Request, title: str, text: str = "", start: float = 0, seconds: float = 18):
    """Тело запроса - файл записи. Текст образца этой модели не нужен: не прислали - не распознаём (ставим отметку, чтобы пресет не считался «без текста»)."""
    if make.get("state") == "run":
        raise HTTPException(409, "уже создаю голос - дождитесь")
    make.clear()
    make.update(state="run", done=0, total=4, text="принимаю файл записи", error="")
    try:
        body = await request.body()
        info = await run_in_threadpool(voices.voice_from_file, body, title.strip() or "Голос", text.strip() or "-", start, seconds, lambda n, t: make.update(done=n - 1, text=t))
    except ValueError as e:
        make.update(state="fail", error=str(e))
        raise HTTPException(400, str(e))
    except Exception as e:
        print(f"[голос] ОШИБКА: {e!r}")
        make.update(state="fail", error=str(e))
        raise HTTPException(500, f"не получилось создать голос: {e}")
    make.update(state="done", done=4, text="готово")
    print(f"[голос] создан «{info['title']}» ({info['code']}), {info['seconds']} c")
    return info


@app.post("/voices/{code}/warm")
def warm_voice(code: str):
    t0 = time.time()
    try:
        with gpu:
            engine.warm(code_of(code))
    except FileNotFoundError:
        raise HTTPException(404, "нет такого голоса")
    except Exception as e:
        print(f"[голос] модель не разобрала образец {code}: {e!r}")
        raise HTTPException(500, f"модель не смогла разобрать образец: {e}")
    return {"ok": True, "took": round(time.time() - t0, 2)}


@app.put("/voices/{code}")
def edit_voice(code: str, e: Edit):
    try:
        if e.model is not None and not re.fullmatch(r"(base|[a-z0-9_-]+/checkpoint-[a-z0-9-]+)?", e.model):
            raise HTTPException(400, "нет такой модели")
        info = voices.edit_voice(code_of(code), e.title, e.text, e.model)
        if e.role:
            voices.set_role(e.role, code_of(code))
        if e.model is not None:  # новую модель грузим сразу, не дожидаясь первой реплики
            threading.Thread(target=pool.preload, args=(gpu,), daemon=True).start()
        return info
    except FileNotFoundError:
        raise HTTPException(404, "нет такого голоса")


@app.delete("/voices/{code}")
def remove_voice(code: str):
    try:
        voices.delete_voice(code_of(code))
    except PermissionError as e:
        raise HTTPException(409, str(e))
    return {"ok": True}


@app.get("/datasets")
def get_sets():
    return {"sets": data.list_sets(), "cut": {**cut, "sec": round(time.time() - cut["at"])} if cut.get("state") == "run" and cut.get("at") else cut}


@app.post("/datasets")
async def add_recording(request: Request, name: str, src: str = "запись", lang: str = ""):
    """Тело запроса - файл длинной записи: распознаётся и режется на фразы (ход - в cut, GET /datasets)."""
    if cut.get("state") == "run":
        raise HTTPException(409, "уже разбираю запись - дождитесь")
    cut.clear()
    cut.update(state="run", done=0, total=3, text="принимаю файл записи", error="", at=time.time())
    body = await request.body()

    def stage(done, total, text, /, **sub):  # «/»: в sub тоже приходит total (сколько секунд записи всего) - без него вызов падал «multiple values for argument total»; at - когда начался текущий этап: вкладка показывает, сколько он уже идёт
        cut.update(done=done, total=total, text=text, sub=sub or None, **({} if cut.get("text") == text else {"at": time.time()}))

    def work():
        with gpu:
            return data.add_recording(name, body, src, lang if lang in ("ru", "en") else "", stage)
    try:
        info = await run_in_threadpool(work)
    except ValueError as e:
        cut.update(state="fail", error=str(e))
        raise HTTPException(400, str(e))
    except Exception as e:
        print(f"[набор] ОШИБКА: {e!r}")
        cut.update(state="fail", error=str(e))
        raise HTTPException(500, f"не получилось разобрать запись: {e}")
    cut.update(state="done", done=3, text="готово", sub=None)
    return info


@app.get("/datasets/{name}")
def get_set(name: str):
    return data.read(data.clean(name))


@app.get("/datasets/{name}/{clip}/audio")
def clip_audio(name: str, clip: str):
    path = data.ROOT / data.clean(name) / f"{re.sub(r'[^0-9]', '', clip)}.wav"
    if not path.exists():
        raise HTTPException(404, "нет такой фразы")
    return FileResponse(path, media_type="audio/wav")


@app.put("/datasets/{name}/{clip}")
def edit_clip(name: str, clip: str, e: ClipEdit):
    try:
        return data.edit_clip(data.clean(name), clip, e.text, e.skip)
    except FileNotFoundError:
        raise HTTPException(404, "нет такой фразы")


@app.post("/datasets/{name}/drop")
def drop_clips(name: str, d: ClipDrop):
    if d.src is None and not d.skipped and not d.latin:
        raise HTTPException(400, "не сказано, что удалять")
    if not (data.ROOT / data.clean(name) / "clips.json").exists():
        raise HTTPException(404, "нет такого набора")
    return data.drop_clips(data.clean(name), d.src, d.skipped, d.latin)


@app.delete("/datasets/{name}")
def remove_set(name: str):
    data.delete_set(name)
    return {"ok": True}


@app.post("/tts")
def tts(say: Say):
    text = say.text.strip()
    if not text:
        raise HTTPException(400, "пустой текст")
    style = {k: v for k, v in {"audio_temperature": say.temperature, "audio_top_p": say.top_p, "audio_top_k": say.top_k, "audio_repetition_penalty": say.repetition_penalty}.items() if v is not None}
    t0 = time.time()
    try:
        speaker = pool.get(say.voice, gpu)
        with gpu:
            samples, sr = speaker.speak(text, say.voice, style)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        print(f"[tts] ОШИБКА {say.voice}: {e!r}")
        raise HTTPException(500, f"модель не справилась: {e}")
    t1 = time.time()
    samples, cut_s = squeeze(samples, sr, say.pause) if say.pause > 0 else (samples, 0.0)
    heard = voices.words_of(samples, sr, lang_of(text))  # слушаем готовое: не наговорила ли модель лишнего после текста
    samples, tail_s, extra = trim_tail(samples, sr, text, heard)
    if tail_s:
        print(f"[tts] после текста модель наговорила лишнее - отрезано {tail_s:.1f} c: «{extra[:80] or 'звуки без слов'}»", flush=True)
    samples = polish(samples, sr, say.bright, say.loud)
    blob, ctype = encode(samples, sr)
    exact = align.words_of(samples, sr, text) if say.timings else None
    words = exact or ([w for w in heard if w["e"] <= len(samples) / sr + 0.05] if say.timings else [])
    took = time.time() - t0
    print(f"[tts] {say.voice} ({'дообученная' if speaker.name != BASE else 'стандартная'} модель) {lang_of(text)} {len(samples) / sr:.1f} c звука за {took:.1f} c (модель {t1 - t0:.1f} c, обработка и тайминги {time.time() - t1:.1f} c; из пауз убрано {cut_s:.1f} c при пороге {say.pause} c; живость {say.temperature or 1.7}, разброс {say.top_p or 0.8}), слов с таймингом {len(words)}: {text[:60]}")
    return {"audioBase64": base64.b64encode(blob).decode(), "contentType": ctype, "wordTimings": words, "timingsBy": "align" if exact else "whisper", "voiceId": f"moss:{say.voice}",
            "seconds": round(len(samples) / sr, 2), "took": round(took, 2)}


if __name__ == "__main__":
    model = str(Path(args.home) / "data" / "models" / args.model) if args.model else ""
    print(f"Загружаю MOSS-TTS v1.5 {'(дообученная: ' + args.model + ')' if model else '(базовая)'}...")
    print(f"[запуск] библиотеки загружены за {time.time() - T0:.0f} c{' (без обращений в интернет)' if OFFLINE_OK.exists() else ''}", flush=True)
    __import__("engine").full_speed()
    try:
        t = time.time()
        engine = Engine(model)
        print(f"[запуск] кодек и модель загружены за {time.time() - t:.0f} c", flush=True)
    except Exception:
        if OFFLINE_OK.exists():  # чего-то не оказалось на диске - следующий запуск пойдёт с интернетом и докачает
            OFFLINE_OK.unlink(missing_ok=True)
            print("[запуск] без интернета загрузить не получилось - нажмите «Запустить» ещё раз: недостающее докачается", flush=True)
        raise
    pool = Pool(args.home, args.model, engine)
    pool.preload(gpu)  # модели, выбранные у голосов (у Мии - стандартная, у Пита - своя), - в память сразу
    print("@этап 4/5 готовлю модели таймингов слов (в первый раз скачиваются, около 0,9 ГБ)", flush=True)
    align._load()  # заранее, а не на первой реплике: иначе первая озвучка молча ждёт скачивания (лог владельца 2026-12-14)
    voices.whisper()
    print("@этап 5/5 прогреваю модель (короткая пробная фраза, чтобы первая реплика не была медленной)", flush=True)
    engine.prime(next((v["code"] for v in voices.list_voices()), None))
    print(f"Готово: {engine.device}, звук {engine.sr} Гц; голоса: {', '.join(v['title'] for v in voices.list_voices()) or 'пока нет'}")
    try:
        OFFLINE_OK.write_text("ok", encoding="utf-8")
        __import__("huggingface_hub").constants.HF_HUB_OFFLINE = False  # дальше интернет снова можно: модель распознавания для наборов скачивается при первом разборе записи
    except Exception as e:
        print(f"[запуск] отметку «всё скачано» поставить не удалось: {e!r}", flush=True)
    print(f"[запуск] весь запуск занял {time.time() - T0:.0f} c", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")
