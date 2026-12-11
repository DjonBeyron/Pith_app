"""Установка MOSS-TTS в папку владельца - шаги по порядку (часть пускателя; общее - в moss_ctl.py). Повторная установка данные (data/) не трогает."""
import io
import json
import shutil
import tarfile
import time
import urllib.request
import zipfile
from pathlib import Path

from moss_ctl import CODEC, HERE, MODEL, REPO_SHA, SETUP, WIN, api, dir_size, env, model_bytes, paths, slow, state, stop

UV_URL = "https://github.com/astral-sh/uv/releases/latest/download/" + ("uv-x86_64-pc-windows-msvc.zip" if WIN else "uv-x86_64-unknown-linux-gnu.tar.gz")


def run(cmd, tag, h, cwd=None):
    if api["spawn"](cmd, tag, cwd=cwd or h, env=env(h)).wait() != 0:
        raise RuntimeError("команда завершилась с ошибкой - смотрите журнал")


def get_uv(h: Path):
    """uv - установщик пакетов одним файлом: сам ставит Python 3.12 и пакеты нужных версий, в разы быстрее pip. Не скачался - обойдёмся обычным pip."""
    p = paths(h)
    if p["uv"].exists():
        return
    try:
        got = {"have": 0, "total": None, "label": "Скачиваю установщик пакетов"}
        state["meter"] = lambda: got
        with urllib.request.urlopen(UV_URL, timeout=60) as r:
            got["total"], parts = int(r.headers.get("Content-Length") or 0) or None, []
            while chunk := r.read(262144):
                parts.append(chunk)
                got["have"] += len(chunk)
            blob = b"".join(parts)
        p["uv"].parent.mkdir(parents=True, exist_ok=True)
        if WIN:
            with zipfile.ZipFile(io.BytesIO(blob)) as z:
                p["uv"].write_bytes(z.read(next(n for n in z.namelist() if n.endswith("uv.exe"))))
        else:
            with tarfile.open(fileobj=io.BytesIO(blob)) as t:
                p["uv"].write_bytes(t.extractfile(next(m for m in t.getmembers() if m.name.endswith("/uv"))).read())
            p["uv"].chmod(0o755)
    except Exception as e:
        api["log"](f"[moss-установка] uv не скачался ({e}) - ставлю обычным pip, это дольше")


def make_venv(h: Path):
    p = paths(h)
    if p["uv"].exists():
        return run([p["uv"], "venv", "--python", "3.12", "--clear", h / "venv"], "moss-установка", h)
    run(api["base_python"]() + ["-m", "venv", "--clear", str(h / "venv")], "moss-установка", h)
    run([p["py"], "-m", "pip", "install", "--upgrade", "pip"], "moss-установка", h)


REPO_FILES = ["__init__.py", "configuration_moss_tts.py", "gpt2_decoder.py", "modeling_moss_tts.py", "processing_moss_tts.py", "qwen3_decoder.py", "streaming.py",
              "finetuning/__init__.py", "finetuning/common.py", "finetuning/dataset.py", "finetuning/prepare_data.py", "finetuning/sft.py"]


def get_repo(h: Path):
    """Код MOSS-TTS закреплённой версии (скрипты дообучения) - пофайлово с GitHub: git не нужен, лишнего (примеры звука) не качаем."""
    p, mark = paths(h), h / "repo" / ".sha"
    if mark.exists() and mark.read_text().strip() == REPO_SHA and p["repo"].exists():
        return
    shutil.rmtree(h / "repo", ignore_errors=True)
    got = {"have": 0, "total": len(REPO_FILES), "label": "Скачиваю код MOSS-TTS", "unit": "файлов"}
    state["meter"] = lambda: got
    for rel in REPO_FILES:
        with urllib.request.urlopen(f"https://raw.githubusercontent.com/OpenMOSS/MOSS-TTS/{REPO_SHA}/moss_tts_local_v1.5/{rel}", timeout=60) as r:
            out = p["repo"] / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(r.read())
        got["have"] += 1
    mark.write_text(REPO_SHA)


def packages(h: Path):
    p, gpu, req = paths(h), shutil.which("nvidia-smi") is not None, HERE / "moss_requirements.txt"
    # установщик пакетов процентов не сообщает и общий размер заранее неизвестен - показываем, сколько уже записано на диск (это растёт по-настоящему)
    size, base = slow(lambda: dir_size(h / "venv") + dir_size(h / "uv-cache")), dir_size(h / "venv") + dir_size(h / "uv-cache")
    state["meter"] = lambda: {"have": max(0, size() - base), "total": None, "label": "Пакеты: скачано и записано на диск"}
    if p["uv"].exists():
        return run([p["uv"], "pip", "install", "--python", p["py"], "--torch-backend", "cu128" if gpu else "cpu", "-r", req], "moss-установка", h)
    run([p["py"], "-m", "pip", "install", "-r", req] + (["--extra-index-url", "https://download.pytorch.org/whl/cu128"] if gpu else []), "moss-установка", h)


def get_models(h: Path):
    state["meter"] = lambda: model_bytes(h)
    run([paths(h)["py"], "-c", f"from huggingface_hub import snapshot_download as d\nfor r in ({MODEL!r}, {CODEC!r}):\n    print('скачиваю', r, flush=True); d(r)"], "moss-установка", h)


def check(h: Path):
    run([paths(h)["py"], "-c", "import torch, torchaudio, transformers\nprint('torch', torch.__version__, 'transformers', transformers.__version__, 'видеокарта:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'нет (процессор)')"],
        "moss-установка", h)


STEPS = [("скачиваю установщик пакетов (uv)", get_uv), ("создаю окружение Python 3.12", make_venv), ("скачиваю код MOSS-TTS", get_repo),
         ("ставлю PyTorch и пакеты нужных версий (несколько ГБ)", packages), ("скачиваю модель MOSS-TTS и кодек звука", get_models), ("проверяю, что всё на месте", check)]


def install(h: Path):
    job = state["job"] = {"state": "run", "step": 0, "total": len(STEPS), "text": "", "error": ""}
    try:
        stop()
        for d in ("data/voices", "data/datasets", "data/models", "hf"):
            (h / d).mkdir(parents=True, exist_ok=True)
        for i, (text, fn) in enumerate(STEPS):
            job.update(step=i, text=text)
            state["meter"] = None
            api["log"](f"[moss-установка] шаг {i + 1}/{len(STEPS)}: {text}")
            fn(h)
        paths(h)["done"].write_text(json.dumps({"setup": SETUP, "home": str(h), "at": time.strftime("%Y-%m-%d %H:%M")}), encoding="utf-8")
        job.update(step=len(STEPS), state="done", text="установлено")
    except Exception as e:
        job.update(state="fail", error=f"шаг «{job['text']}»: {e}")
        api["log"](f"[moss-установка] ОШИБКА: {e!r}")
    state["meter"] = None
