"""MOSS-TTS (второй движок озвучки Pithy) - часть пускателя: установка в папку, которую указал владелец, запуск сервера и дообучения.

Всё, что принадлежит MOSS, лежит в ОДНОЙ папке (её путь помнится в профиле Windows, ~/.pithy-local-tts.json, и переживает обновление программы):
  uv/, uv-cache/, python/ - установщик пакетов и его кэш (повторная установка и перенос на другой ПК - быстро, без скачивания заново);
  venv/                   - окружение Python с пакетами нужных версий (не переносится - пересобирается кнопкой «Установить» из кэша);
  repo/                   - код MOSS-TTS закреплённой версии (скрипты дообучения);
  hf/                     - скачанные модели;
  data/                   - ДАННЫЕ ВЛАДЕЛЬЦА: voices/ (пресеты), datasets/ (фразы для дообучения), models/ (дообученные модели). Установка и обновление их не трогают.
Перенос на другой ПК: скопировать папку целиком, указать её во вкладке и нажать «Установить».
"""
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
CFG = Path.home() / ".pithy-local-tts.json"
PORT, SETUP = 8766, 1  # SETUP - номер набора шагов установки: подняли - вкладка попросит «Установить» ещё раз (данные сохраняются)
WIN = sys.platform == "win32"
REPO_SHA = "6d24d68d3cb785c9ce8b627e18e1ae83c162c7f0"  # закреплённая версия кода OpenMOSS/MOSS-TTS
MODEL, CODEC = "OpenMOSS-Team/MOSS-TTS-Local-Transformer-v1.5", "OpenMOSS-Team/MOSS-Audio-Tokenizer-v2"
# Только адреса самого Pithy: прод, превью-сборки проекта владельца на Vercel и локальная разработка
ORIGIN = re.compile(r"^(https://(pithy-app|pith-app-[\w-]+-djonbeyrons-projects)\.vercel\.app|http://(localhost|127\.0\.0\.1)(:\d+)?)$")
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))

state = {"proc": None, "started": 0.0, "last": [], "job": None, "train": None, "train_name": "", "meter": None, "boot": {}}
api = {}  # что даёт пускатель: spawn, log, stop_qwen, base_python, repo_total


def bind(**kw):
    api.update(kw)
    global moss_install
    import moss_install  # после определения всего, чем он пользуется (он импортирует этот модуль)


def cfg() -> dict:
    try:
        return json.loads(CFG.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_cfg(**patch):
    CFG.write_text(json.dumps({**cfg(), **patch}, ensure_ascii=False), encoding="utf-8")


def home():
    h = cfg().get("moss_home")
    return Path(h) if h else None


def paths(h: Path) -> dict:
    return {"py": h / "venv" / ("Scripts/python.exe" if WIN else "bin/python"), "uv": h / "uv" / ("uv.exe" if WIN else "uv"), "repo": h / "repo" / "moss_tts_local_v1.5",
            "done": h / "venv" / ".pithy-moss-installed", "data": h / "data"}


def env(h: Path) -> dict:
    return {"HF_HOME": str(h / "hf"), "HF_HUB_DISABLE_SYMLINKS_WARNING": "1", "UV_CACHE_DIR": str(h / "uv-cache"), "UV_PYTHON_INSTALL_DIR": str(h / "python"),
            "PITHY_MOSS_HOME": str(h), "PITHY_VOICES": str(h / "data" / "voices"), "PYTHONUTF8": "1", "TOKENIZERS_PARALLELISM": "false",
            "HF_HUB_DOWNLOAD_TIMEOUT": "60", "HF_HUB_ETAG_TIMEOUT": "60"}


def installed(h) -> bool:
    """Установлено именно в этой папке и этим набором шагов (скопированное с другого ПК окружение не годится - пересобирается)."""
    try:
        mark = json.loads(paths(h)["done"].read_text(encoding="utf-8"))
        return mark.get("setup") == SETUP and mark.get("home") == str(h)
    except Exception:
        return False


def stale(h) -> bool:
    """Здесь уже ставили, но набором шагов прежней версии программы: вкладка сама повторит установку (данные сохраняются, скачанное берётся из папки)."""
    try:
        mark = json.loads(paths(h)["done"].read_text(encoding="utf-8"))
        return mark.get("home") == str(h) and mark.get("setup") != SETUP
    except Exception:
        return False


def health():
    try:
        with DIRECT.open(f"http://127.0.0.1:{PORT}/health", timeout=1.5) as r:
            return json.loads(r.read())
    except Exception:
        return None


def kill(proc):
    if proc and proc.poll() is None:
        if WIN:  # вместе с дочерними процессами (обучение запускает скрипты MOSS отдельными процессами)
            subprocess.run(["taskkill", "/f", "/t", "/pid", str(proc.pid)], capture_output=True)
        else:
            proc.terminate()
        try:
            proc.wait(10)
        except Exception:
            proc.kill()


def stop():
    kill(state["proc"])
    state["proc"] = state["hl"] = None


def need(h):
    if not h or not installed(h):
        raise RuntimeError("MOSS не установлен: укажите папку и нажмите «Установить»")


def start(model: str = ""):
    h = home()
    need(h)
    if training():
        raise RuntimeError("идёт дообучение - видеокарта занята; дождитесь конца или остановите его")
    stop()
    if model and not (h / "data" / "models" / model / "config.json").exists():  # выбранную дообученную модель удалили (журнал владельца 2026-12-16: сервер падал на запуске) - берём стандартную
        api["log"](f"[moss] дообученной модели «{model}» больше нет на диске - запускаю стандартную")
        model = ""
    save_cfg(moss_model=model)
    state.update(started=time.time(), last=[])
    state["boot"].clear()
    state["proc"] = api["spawn"]([paths(h)["py"], HERE / "moss_server.py", "--home", h, "--port", PORT, "--model", model], "moss-сервер", cwd=HERE, env=env(h), keep=state["last"], boot=state["boot"])


def training() -> bool:
    return bool(state["train"] and state["train"].poll() is None)


def train(body: dict):
    h = home()
    need(h)
    if training():
        raise RuntimeError("дообучение уже идёт")
    name = re.sub(r"[^a-z0-9_-]+", "-", str(body.get("name") or "").lower()).strip("-") or time.strftime("run-%m%d-%H%M")
    stop()
    api["stop_qwen"]()  # видеокарта нужна обучению целиком
    cmd = [paths(h)["py"], HERE / "moss_train.py", "--home", h, "--dataset", body.get("dataset", ""), "--name", name, "--epochs", int(body.get("epochs") or 3),
           "--lr", float(body.get("lr") or 2e-5), "--depth", body.get("depth") or "medium", "--ref", body.get("ref") or ""]
    state["train_name"], state["train_seen"] = name, None
    (h / "data" / "models" / name / "progress.json").unlink(missing_ok=True)  # ход прошлого обучения с тем же именем
    state["train"] = api["spawn"](cmd, "moss-обучение", cwd=HERE, env=env(h))


def progress(h: Path):
    """Ход дообучения: его пишет moss_train.py в data/models/<имя>/progress.json. Процесс остановлен, а там «идёт» - значит остановили или упал."""
    name = state["train_name"]
    if not name:
        return None
    try:
        p = state["train_seen"] = json.loads((h / "data" / "models" / name / "progress.json").read_text(encoding="utf-8"))
    except Exception:  # файла ещё нет или его в этот миг переписывают - показываем прошлое прочитанное, а не «запускаю» (полоса мигала)
        p = dict(state.get("train_seen") or {"state": "run", "stage": "запускаю"})
    if p.get("at") and p.get("state") == "run":
        p = {**p, "sec": round(time.time() - p["at"])}
    if p.get("state") == "run" and not training():
        p.update(state="fail", error=p.get("error") or "обучение остановлено или процесс завершился - смотрите журнал")
    return {**p, "name": name}


def dir_size(path: Path, live=False) -> int:
    """Сколько байт в папке (со всеми вложенными). live - спрашивать размер у самого файла, а не из оглавления папки: Windows обновляет оглавление, только когда файл закрыт,
    и у файла, который сейчас скачивается, там стоит 0 (лог владельца 2026-12-14: полоса «0 МБ» и ложное «нет движения» при идущем скачивании). Дороже - только для папок загрузок."""
    os, total, todo = __import__("os"), 0, [path]
    while todo:
        try:
            for e in os.scandir(todo.pop()):
                if e.is_dir(follow_symlinks=False):
                    todo.append(e.path)
                elif e.is_file(follow_symlinks=False):
                    total += os.stat(e.path).st_size if live else e.stat(follow_symlinks=False).st_size
        except OSError:
            pass
    return total


def slow(fn, every=3.0):
    """Дорогой замер (обход большой папки) - не чаще раза в every секунд, между замерами - прежнее значение."""
    box = {"at": 0.0, "v": 0}

    def get():
        if time.time() - box["at"] > every:
            box.update(v=fn(), at=time.time())
        return box["v"]
    return get


def timed(job):
    """Задача установки для вкладки: + sec - сколько секунд идёт текущий шаг (видно, что шаг не завис, даже когда считать внутри него нечего)."""
    return {**job, "sec": round(time.time() - job["at"])} if job and job.get("at") and job["state"] == "run" else job


def booting(boot: dict, hub: Path = None):
    """Этап запуска сервера для вкладки: { step, total, text, sec } (+ got - сколько байт скачано за этот этап, если этап что-то скачивает); сервер этапов ещё не сообщал - None."""
    if not boot.get("total"):
        return None
    out = {"step": boot["step"], "total": boot["total"], "text": boot["text"], "sec": round(time.time() - boot["at"])}
    if hub:
        cur = dir_size(hub, True)
        if boot.get("base") is None:
            boot["base"] = cur
        out["got"] = max(0, cur - boot["base"])
    return out


def metered(st: dict, meter):
    """Ход текущего шага для полосы во вкладке: meter() -> { have, total (None - неизвестно), label, unit? }; скорость дописывается по разнице за последние секунды."""
    if not meter:
        return None
    m = dict(meter())
    prev, now = st.get("m_prev"), time.time()
    if not prev or prev[2] != m.get("label") or now - prev[1] > 3:
        st["m_speed"] = max(0, (m["have"] - prev[0]) / (now - prev[1])) if prev and prev[2] == m.get("label") else 0
        st["m_prev"] = (m["have"], now, m.get("label"))
    seen, pulse = st.get("m_seen"), m.pop("pulse", m["have"])  # pulse - любое движение на диске (шире, чем have): по нему считаем «нет движения»
    if not seen or seen[0] != pulse or seen[2] != m.get("label"):
        seen = st["m_seen"] = (pulse, now, m.get("label"))
    return {**m, "idle": round(now - seen[1]), "speed": round(st.get("m_speed") or 0) if m.get("unit", "bytes") == "bytes" else 0}


def folder_gb(path: Path) -> float:
    return round(dir_size(path) / 1e9, 1)


def models(h: Path) -> list:
    out = []
    for ck in sorted((h / "data" / "models").glob("*/checkpoint-*")):
        if (ck / "config.json").exists():
            out.append({"path": f"{ck.parent.name}/{ck.name}", "run": ck.parent.name, "ckpt": ck.name, "gb": folder_gb(ck)})
    return out


def datasets(h: Path) -> list:
    out = []
    for f in sorted((h / "data" / "datasets").glob("*/clips.json")):
        try:
            clips = [c for c in json.loads(f.read_text(encoding="utf-8")).get("clips", []) if not c.get("skip") and c.get("text", "").strip()]
            out.append({"name": f.parent.name, "clips": len(clips), "seconds": round(sum(c.get("seconds", 0) for c in clips))})
        except Exception:
            pass
    return out


def model_bytes(h: Path) -> dict:
    """Сколько байт модели уже на диске и сколько всего (шаг «скачиваю модель»); размер на Hugging Face узнать не удалось - total None."""
    have, total, known = 0, 0, True  # только файлы самой модели (размер - у файла, не из оглавления): служебный кэш Xet в полосу не идёт, иначе она раньше времени показывает 100%
    for repo in (MODEL, CODEC):
        have += dir_size(h / "hf" / "hub" / ("models--" + repo.replace("/", "--")) / "blobs", True)
        t = api["repo_total"](repo)
        known, total = known and bool(t), total + (t or 0)
    return {"have": min(have, total) if known else have, "total": total if known else None, "label": "Скачиваю модель", "pulse": dir_size(h / "hf", True)}


def free_gb(path: Path):
    for p in [path, *path.parents]:
        if p.exists():
            return round(shutil.disk_usage(p).free / 1e9)
    return None


def status() -> dict:
    h, job, proc = home(), state["job"], state["proc"]
    hl = state.get("hl") if proc else None  # проверяет фоновый поток пускателя (launcher.watch): ответ вкладке не ждёт сеть
    server = "on" if hl else "off" if proc is None else "starting" if proc.poll() is None else "crashed"
    out = {"home": str(h) if h else "", "suggest": str(HERE / "moss"), "stale": bool(h and stale(h)), "installed": bool(h and installed(h)), "port": PORT, "server": server, "health": hl,
           "seconds": round(time.time() - state["started"]) if proc else 0, "exit": proc.poll() if proc else None, "last": state["last"], "job": timed(job), "model": cfg().get("moss_model", ""),
           "training": training(), "boot": booting(state["boot"], h / "hf" / "hub" if h else None) if server == "starting" else None}
    if h:
        out.update(free_gb=free_gb(h), models=models(h), datasets=datasets(h), train=progress(h), download=metered(state, state["meter"]) if job and job["state"] == "run" else None)
    return out


def command(name: str, body: dict):
    if name in ("home", "install"):
        raw = str(body.get("home") or "").strip().strip('"')
        if not raw or not Path(raw).is_absolute():
            raise RuntimeError("укажите полный путь к папке, например D:\\pithy-moss")
        if state["job"] and state["job"]["state"] == "run":
            raise RuntimeError("установка уже идёт")
        h = Path(raw)
        h.mkdir(parents=True, exist_ok=True)
        save_cfg(moss_home=str(h))
        if name == "install":
            threading.Thread(target=moss_install.install, args=(h,), daemon=True).start()
            time.sleep(0.2)
    elif name in ("start", "restart"):
        start(str(body.get("model") if body.get("model") is not None else cfg().get("moss_model", "")))
    elif name == "stop":
        stop()
    elif name == "install-stop":  # зависшую установку можно снять из вкладки; скачанное остаётся, повторная установка продолжит
        state["cancel"] = True
        kill(state.get("jp"))
    elif name == "train":
        train(body)
    elif name == "train-stop":
        kill(state["train"])
    elif name == "model-delete":
        h, rel = home(), str(body.get("path") or "")
        if not h or not re.fullmatch(r"[a-z0-9_-]+(/checkpoint-[a-z0-9-]+)?", rel):
            raise RuntimeError("нет такой модели")
        if cfg().get("moss_model", "").startswith(rel) and state["proc"]:
            raise RuntimeError("эта модель сейчас запущена - сначала остановите сервер или включите другую")
        shutil.rmtree(h / "data" / "models" / rel)
        if cfg().get("moss_model", "").startswith(rel):  # удалили ту, что выбрана для запуска, - дальше запускается стандартная
            save_cfg(moss_model="")
    elif name == "set-delete":  # удалить набор фраз - работает и при выключенном сервере MOSS (после обучения он выключен, а кнопки удаления раньше были только при включённом)
        h, rel = home(), str(body.get("name") or "")
        if not h or not re.fullmatch(r"[a-z0-9_-]+", rel):
            raise RuntimeError("нет такого набора")
        if state["train"] and state["train"].poll() is None:
            raise RuntimeError("идёт обучение - набор сейчас трогать нельзя")
        shutil.rmtree(h / "data" / "datasets" / rel, ignore_errors=True)
    else:
        raise RuntimeError("нет такой команды")
