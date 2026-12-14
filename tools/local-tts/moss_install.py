"""Установка MOSS-TTS в папку владельца - шаги по порядку (часть пускателя; общее - в moss_ctl.py). Повторная установка данные (data/) не трогает."""
import io
import json
import shutil
import tarfile
import time
import urllib.request
import zipfile
from pathlib import Path

from moss_ctl import CODEC, HERE, cfg, MODEL, REPO_SHA, SETUP, WIN, api, dir_size, env, kill, model_bytes, paths, slow, start, state, stop

UV_URL = "https://github.com/astral-sh/uv/releases/latest/download/" + ("uv-x86_64-pc-windows-msvc.zip" if WIN else "uv-x86_64-unknown-linux-gnu.tar.gz")


def run(cmd, tag, h, cwd=None, extra=None, stuck=None):
    """Команда шага. stuck = (замер, секунд): замер не растёт столько секунд - команда зависла, останавливаем её и говорим об этом (вернётся "stuck")."""
    proc = state["jp"] = api["spawn"](cmd, tag, cwd=cwd or h, env={**env(h), **(extra or {})})
    seen, at = -1, time.time()
    while proc.poll() is None:
        time.sleep(1)
        if stuck and time.time() - at > 5:
            now = stuck[0]()
            if now != seen:
                seen, at = now, time.time()
            elif time.time() - at > stuck[1]:
                kill(proc)
                return "stuck"
    if state.get("cancel"):
        raise RuntimeError("остановлено по вашей просьбе")
    if proc.returncode != 0:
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
    size, base = slow(lambda: dir_size(h / "python", True) + dir_size(h / "venv"), 2), dir_size(h / "python", True) + dir_size(h / "venv")
    state["meter"] = lambda: {"have": max(0, size() - base), "total": None, "label": "Python: скачано и записано на диск"}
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
    size, base = slow(lambda: dir_size(h / "venv") + dir_size(h / "uv-cache", True)), dir_size(h / "venv") + dir_size(h / "uv-cache", True)
    state["meter"] = lambda: {"have": max(0, size() - base), "total": None, "label": "Пакеты: скачано и записано на диск"}
    if p["uv"].exists():
        return run([p["uv"], "pip", "install", "--python", p["py"], "--torch-backend", "cu128" if gpu else "cpu", "-r", req], "moss-установка", h)
    run([p["py"], "-m", "pip", "install", "-r", req] + (["--extra-index-url", "https://download.pytorch.org/whl/cu128"] if gpu else []), "moss-установка", h)


STUCK = 420  # секунд без единого нового байта на диске - скачивание модели считаем зависшим


def get_models(h: Path):
    """Модель (17 ГБ) качается с продолжением. Сначала - тем же ускоренным способом Xet, каким начато: он подхватывает уже скачанные гигабайты из своей папки (hf/xet).
    Зависло (за STUCK секунд на диск не пришло ни байта) - останавливаем и пробуем снова; после двух зависаний Xet - обычный HTTPS (недокачанные Xet-ом файлы он продолжить
    не может - они пишутся не подряд, - поэтому их начинает заново; целиком скачанные файлы остаются)."""
    size = lambda: dir_size(h / "hf", True)  # noqa: E731
    code = f"from huggingface_hub import snapshot_download as d\nfor r in ({MODEL!r}, {CODEC!r}):\n    print('скачиваю', r, flush=True); d(r, max_workers=4)"
    for n in range(4):
        plain = n >= 2
        if n == 2:
            for f in (h / "hf" / "hub").rglob("*.incomplete"):
                f.unlink(missing_ok=True)
        state["meter"] = lambda: {**model_bytes(h), "label": "Скачиваю модель" + (f" (попытка {n + 1})" if n else "")}
        api["log"](f"[moss-установка] модель: попытка {n + 1} из 4, способ - {'обычный HTTPS' if plain else 'Xet'}; в папке загрузок уже {size() // 1048576} МБ")
        if run([paths(h)["py"], "-c", code], "moss-установка", h, extra={"HF_HUB_DISABLE_XET": "1"} if plain else None, stuck=(size, STUCK)) != "stuck":
            return
        api["log"](f"[moss-установка] за {STUCK // 60} мин на диск не пришло ни байта - останавливаю и пробую снова (скачанное остаётся)")
    raise RuntimeError("модель не скачивается: связь с хранилищем Hugging Face стоит (4 попытки). Включите VPN или другую сеть и нажмите «Установить» снова - продолжит с уже скачанного")


def check(h: Path):
    run([paths(h)["py"], "-c", "import torch, torchaudio, transformers\nprint('torch', torch.__version__, 'transformers', transformers.__version__, 'видеокарта:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'нет (процессор)')"],
        "moss-установка", h)


STEPS = [("скачиваю установщик пакетов (uv)", get_uv), ("создаю окружение Python 3.12", make_venv), ("скачиваю код MOSS-TTS", get_repo),
         ("ставлю PyTorch и пакеты нужных версий (несколько ГБ)", packages), ("скачиваю модель MOSS-TTS и кодек звука", get_models), ("проверяю, что всё на месте", check)]


def install(h: Path):
    job = state["job"] = {"state": "run", "step": 0, "total": len(STEPS), "text": "", "error": ""}
    state["cancel"] = False
    try:
        stop()
        for d in ("data/voices", "data/datasets", "data/models", "hf"):
            (h / d).mkdir(parents=True, exist_ok=True)
        for i, (text, fn) in enumerate(STEPS):
            if state.get("cancel"):
                raise RuntimeError("остановлено по вашей просьбе")
            job.update(step=i, text=text, at=time.time())
            state["meter"] = None
            api["log"](f"[moss-установка] шаг {i + 1}/{len(STEPS)}: {text}")
            fn(h)
        paths(h)["done"].write_text(json.dumps({"setup": SETUP, "home": str(h), "at": time.strftime("%Y-%m-%d %H:%M")}), encoding="utf-8")
        job.update(step=len(STEPS), state="done", text="установлено")
        start(cfg().get("moss_model", ""))  # сразу запускаем сервер: без него закрыты «Голоса», «Обучение по образцу» и «Проба», а владелец не обязан знать, что его надо включить отдельно
    except Exception as e:
        job.update(state="fail", error=f"шаг «{job['text']}»: {e}")
        api["log"](f"[moss-установка] ОШИБКА: {e!r}")
    state["meter"] = None
