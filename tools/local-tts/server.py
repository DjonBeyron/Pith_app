"""Сервер локальной озвучки Pithy (замена ElevenLabs на своей видеокарте). Запускается пускателем (launcher.py) по кнопке во вкладке «Озвучка ПК».

/tts отвечает той же формой, что функция tts-elevenlabs: { audioBase64, contentType, wordTimings }.
Голоса - пресеты в папке voices/ (presets.py): создать из записи, придумать по описанию, удалить, послушать образец.
"""
import argparse
import base64
import re
import threading
import time

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

import align
import presets as voices
from engine import DESIGN_MODEL, VOICES, Engine, encode, lang_of, load_kwargs
from polish import clean_style, polish

ap = argparse.ArgumentParser()
ap.add_argument("--model", default="1.7B", choices=["1.7B", "0.6B"])
ap.add_argument("--port", type=int, default=8765)
args = ap.parse_args()

ORIGIN = r"^(https://pith[\w-]*\.vercel\.app|http://(localhost|127\.0\.0\.1)(:\d+)?)$"  # тот же список, что у пускателя
app = FastAPI()
try:  # Chrome спрашивает разрешение «сайт из интернета -> программа на компьютере»: новая Starlette без allow_private_network отвечает на это отказом
    app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN, allow_methods=["*"], allow_headers=["*"], allow_private_network=True)
    app.build_middleware_stack()
except TypeError:  # старая Starlette такого параметра не знает и не мешает - заголовок ставит guard ниже
    app.user_middleware.clear()
    app.middleware_stack = None
    app.add_middleware(CORSMiddleware, allow_origin_regex=ORIGIN, allow_methods=["*"], allow_headers=["*"])
engine = None
gpu = threading.Lock()  # видеокарта одна: реплики и «придумать голос» идут по очереди
job = {"state": "idle"}  # «придумать голос»: { state: run|done|fail, done, total, text, error, codes }
make = {"state": "idle"}  # «голос из записи»: { state: run|done|fail, done, total, text, error } - ход создания для полосы во вкладке


@app.middleware("http")
async def guard(request: Request, call_next):
    origin = request.headers.get("origin", "")
    if origin and not re.match(ORIGIN, origin):
        return JSONResponse({"detail": "этому сайту нельзя"}, status_code=403)
    resp = await call_next(request)
    resp.headers["Access-Control-Allow-Private-Network"] = "true"  # Chrome: страница из интернета идёт на локальный адрес
    return resp


class Say(BaseModel):
    text: str
    voice: str = "pit"
    timings: bool = True
    temperature: float | None = None   # живость интонации (у модели 0.9): выше - разнообразнее и рискованнее, ниже - ровнее
    top_p: float | None = None
    top_k: int | None = None
    repetition_penalty: float | None = None
    bright: float = 0.0                # подъём верхних частот, дБ (polish.py)
    loud: bool = True                  # выровнять громкость по пику


class Design(BaseModel):
    title: str
    instruct: str
    sample: str = "Hi! Welcome to Mikafe. A pizza for you? We have cheese and pepperoni. Small or large? Anything else, or is that all for today?"
    count: int = 3


@app.get("/health")
def health():
    return {"ok": True, "engine": f"Qwen3-TTS {engine.size}", "device": engine.device, "voices": [v["code"] for v in voices.list_voices()], "busy": gpu.locked()}


@app.get("/voices")
def get_voices():
    return {"voices": voices.list_voices(), "job": job, "make": make}


@app.get("/voices/{code}/audio")
def voice_audio(code: str):
    path = VOICES / f"{re.sub(r'[^a-z0-9_-]', '', code)}.wav"
    if not path.exists():
        raise HTTPException(404, "нет такого голоса")
    return FileResponse(path, media_type="audio/wav")


@app.post("/voices")
async def create_voice(request: Request, title: str, text: str = "", start: float = 0, seconds: float = 18):
    """Тело запроса - сам файл записи. Текст образца не прислали - распознаётся автоматически. Ход работы - в make (GET /voices): вкладка показывает честную полосу."""
    if make.get("state") == "run":
        raise HTTPException(409, "уже создаю голос - дождитесь")
    make.clear()
    make.update(state="run", done=0, total=4, text="принимаю файл записи", error="")
    try:
        body = await request.body()
        # разбор файла и распознавание текста - в отдельном потоке: сервер в это время отвечает вкладке (ход работы, список голосов)
        info = await run_in_threadpool(voices.voice_from_file, body, title.strip() or "Голос", text, start, seconds, lambda n, t: make.update(done=n - 1, text=t))
    except ValueError as e:
        make.update(state="fail", error=str(e))
        raise HTTPException(400, str(e))
    except Exception as e:
        print(f"[голос] ОШИБКА: {e!r}")
        make.update(state="fail", error=str(e))
        raise HTTPException(500, f"не получилось создать голос: {e}")
    make.update(state="done", done=4, text="готово")
    print(f"[голос] создан «{info['title']}» ({info['code']}), {info['seconds']} c, текст: {info['text'][:80]}")
    return info


@app.post("/voices/{code}/warm")
def warm_voice(code: str):
    """Модель разбирает образец голоса сразу (а не при первой реплике): так видно, что образец ей подходит, и первая реплика не ждёт."""
    code = re.sub(r"[^a-z0-9_-]", "", code)
    t0 = time.time()
    try:
        with gpu:
            engine.forget(code)
            engine.prompt(code)
    except FileNotFoundError:
        raise HTTPException(404, "нет такого голоса")
    except Exception as e:
        print(f"[голос] модель не разобрала образец {code}: {e!r}")
        raise HTTPException(500, f"модель не смогла разобрать образец: {e}")
    took = round(time.time() - t0, 2)
    print(f"[голос] образец {code} разобран моделью за {took} c")
    return {"ok": True, "took": took}


class Edit(BaseModel):
    title: str | None = None
    text: str | None = None


@app.put("/voices/{code}")
def edit_voice(code: str, e: Edit):
    """Поправить название и текст образца: точный текст - главное для похожести (распознавание могло ошибиться)."""
    code = re.sub(r"[^a-z0-9_-]", "", code)
    try:
        info = voices.edit_voice(code, e.title, e.text)
    except FileNotFoundError:
        raise HTTPException(404, "нет такого голоса")
    engine.forget(code)
    return info


@app.delete("/voices/{code}")
def remove_voice(code: str):
    voices.delete_voice(re.sub(r"[^a-z0-9_-]", "", code))
    engine.forget(code)
    return {"ok": True}


def design_run(d: Design):
    try:
        with gpu:
            from qwen_tts import Qwen3TTSModel
            job.update(text="загружаю модель «придумать голос» (первый раз скачивается, несколько ГБ)")
            model = Qwen3TTSModel.from_pretrained(DESIGN_MODEL, **load_kwargs())
            for i in range(d.count):
                job.update(done=i, text=f"вариант {i + 1} из {d.count}")
                wavs, sr = model.generate_voice_design(text=d.sample, language=lang_of(d.sample), instruct=d.instruct)
                info = voices.save_voice(wavs[0], sr, f"{d.title} {i + 1}", d.sample, "придуман: " + d.instruct)
                job["codes"].append(info["code"])
            del model
            try:
                import torch
                torch.cuda.empty_cache()
            except Exception:
                pass
        job.update(state="done", done=d.count, text="готово")
    except Exception as e:
        print(f"[придумать голос] ОШИБКА: {e!r}")
        job.update(state="fail", error=str(e))


@app.post("/design")
def design(d: Design):
    if job.get("state") == "run":
        raise HTTPException(409, "уже придумываю голос - дождитесь")
    d.count = min(max(d.count, 1), 6)
    job.clear()
    job.update(state="run", done=0, total=d.count, text="", error="", codes=[])
    threading.Thread(target=design_run, args=(d,), daemon=True).start()
    return job


@app.post("/tts")
def tts(say: Say):
    text = say.text.strip()
    if not text:
        raise HTTPException(400, "пустой текст")
    t0 = time.time()
    try:
        with gpu:
            samples, sr = engine.speak(text, say.voice, clean_style(say.temperature, say.top_p, say.top_k, say.repetition_penalty))
    except FileNotFoundError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        print(f"[tts] ОШИБКА {say.voice}: {e!r}")
        raise HTTPException(500, f"модель не справилась: {e}")
    samples = polish(samples, sr, say.bright, say.loud)
    data, ctype = encode(samples, sr)
    exact = align.words_of(samples, sr, text) if say.timings else None  # точные тайминги (выравнивание по тексту); нет - распознаватель, как раньше
    words = exact or (voices.words_of(samples, sr, lang_of(text)) if say.timings else [])
    took = time.time() - t0
    print(f"[tts] {say.voice} {lang_of(text)} {len(samples) / sr:.1f} c звука за {took:.1f} c, слов с таймингом {len(words)} ({'точно' if exact else 'распознаватель'}): {text[:60]}")
    return {"audioBase64": base64.b64encode(data).decode(), "contentType": ctype, "wordTimings": words, "timingsBy": "align" if exact else "whisper", "voiceId": f"local:{say.voice}",
            "seconds": round(len(samples) / sr, 2), "took": round(took, 2)}


if __name__ == "__main__":
    print(f"Загружаю Qwen3-TTS {args.model} (первый запуск скачивает модель, несколько ГБ)...")
    __import__("engine").full_speed()
    print("@этап 1/2 загружаю модель в видеокарту (в первый раз она скачивается)", flush=True)
    engine = Engine(args.model)
    print("@этап 2/2 готовлю модели таймингов слов (в первый раз скачиваются, около 0,9 ГБ)", flush=True)
    align._load()  # заранее, а не на первой реплике
    voices.whisper()
    print(f"Готово: {engine.device}; голоса: {', '.join(v['title'] for v in voices.list_voices()) or 'пока нет - создайте во вкладке «Озвучка ПК»'}")
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")
