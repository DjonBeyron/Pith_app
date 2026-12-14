"""Пускатель локальной озвучки Pithy: маленькая программа без зависимостей (только Python), живёт в автозапуске Windows.

Страница в браузере не может сама запустить программу на компьютере - это делает пускатель: вкладка «Озвучка ПК» в админке
шлёт ему команды на http://127.0.0.1:8764 (установить, запустить, перезапустить, остановить, показать журнал).
Сам сервер озвучки (server.py, модель на видеокарте) - отдельный процесс на порту 8765; пускатель его стартует и следит за ним.
Ставится один раз: install.bat.
"""
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import launcher_update
import moss_ctl

HERE = Path(__file__).parent
VENV_PY = HERE / "venv" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
DONE = HERE / "venv" / ".pithy-installed"
LOG = HERE / "launcher.log"
PORT, SERVER_PORT, VERSION = 8764, 8765, 26
# Кому можно командовать: сайт Pithy (прод и тестовые адреса Vercel) и локальная разработка. Чужой сайт команду не пройдёт.
ORIGIN = re.compile(r"^(https://pith[\w-]*\.vercel\.app|http://(localhost|127\.0\.0\.1)(:\d+)?)$")
NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0

IDLE_STOP = 20 * 60  # секунд без обращений вкладки и без озвучки - серверы выключаются сами: закрытый браузер не держит модель в видеокарте (владелец 2026-12-14)
state = {"seen": time.time(), "proc": None, "model": "1.7B", "job": None, "started": 0.0, "last": [], "meter": None, "boot": {}}  # last - последние строки сервера (в /status: видно, почему упал)
lock = threading.Lock()


def log(line: str):
    with LOG.open("a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%H:%M:%S')} {line.rstrip()}\n")


def tail(n: int) -> str:
    if not LOG.exists():
        return ""
    return "\n".join(LOG.read_text(encoding="utf-8", errors="replace").splitlines()[-n:])


def pump(proc, tag, keep, boot=None):
    for raw in proc.stdout:
        for part in re.split(r"[\r\n]+", raw):  # прогресс скачивания модели пишется через \r
            m = re.match(r"@этап (\d+)/(\d+) (.*)", part.strip())
            if m and boot is not None:  # сервер сообщает этап запуска - вкладка показывает честную полосу «шаг N из M»
                boot.update(step=int(m[1]), total=int(m[2]), text=m[3], at=time.time(), base=None)
            if part.strip() and "Materializing param" not in part:  # сотни строк «Loading weights» за долю секунды журнал только забивают
                log(f"[{tag}] {part}")
                if keep is not None:  # последние строки процесса: по ним вкладка показывает, почему он упал
                    keep.append(part.strip()[:300])
                    del keep[:-25]


def spawn(cmd, tag, cwd=HERE, env=None, keep=None, boot=None):
    log(f"[{tag}] $ {' '.join(map(str, cmd))}")
    proc = subprocess.Popen(list(map(str, cmd)), cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                            creationflags=NO_WINDOW, env={**__import__("os").environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1", **(env or {})})
    threading.Thread(target=pump, args=(proc, tag, keep, boot), daemon=True).start()
    return proc


DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # мимо системного прокси / VPN


def base_python() -> list:
    """Каким Python собирать окружение: 3.12, если он установлен (через py), иначе тем, которым запущен пускатель."""
    for ver in ("3.12", "3.11", "3.10"):
        try:
            if subprocess.run(["py", f"-{ver}", "-c", ""], capture_output=True, creationflags=NO_WINDOW, timeout=15).returncode == 0:
                return ["py", f"-{ver}"]
        except Exception:
            pass
    return [sys.executable.replace("pythonw", "python")]


HF_REPOS = {"1.7B": ["Qwen/Qwen3-TTS-12Hz-1.7B-Base", "Qwen/Qwen3-TTS-Tokenizer-12Hz"], "0.6B": ["Qwen/Qwen3-TTS-12Hz-0.6B-Base", "Qwen/Qwen3-TTS-Tokenizer-12Hz"]}
totals = {}  # размер репозитория модели на Hugging Face, байт (узнаётся один раз; не узнали - None)


def hf_cache() -> Path:
    env = __import__("os").environ
    return Path(env.get("HF_HUB_CACHE") or (Path(env.get("HF_HOME") or Path.home() / ".cache" / "huggingface") / "hub"))


def fetch_total(repo: str):
    try:
        with urllib.request.urlopen(f"https://huggingface.co/api/models/{repo}?blobs=true", timeout=8) as r:
            totals[repo] = sum(f.get("size") or 0 for f in json.loads(r.read()).get("siblings", [])) or None
    except Exception as e:
        log(f"[пускатель] размер модели {repo} узнать не удалось: {e}")


def repo_total(repo: str):
    if repo not in totals:  # спрашиваем в фоне, чтобы ответ вкладке не ждал интернет
        totals[repo] = None
        threading.Thread(target=fetch_total, args=(repo,), daemon=True).start()
    return totals[repo]


def download_progress(model: str):
    """Сколько файлов модели уже лежит на диске (честный ход скачивания при первом запуске): { have, total } в байтах; total None - размер неизвестен."""
    have, total, known = 0, 0, True
    for repo in HF_REPOS.get(model, []):
        folder = hf_cache() / ("models--" + repo.replace("/", "--")) / "blobs"
        if folder.exists():
            have += sum(f.stat().st_size for f in folder.iterdir() if f.is_file())
        t = repo_total(repo)
        known = known and bool(t)
        total += t or 0
    prev, now = state.get("dl"), time.time()
    speed = max(0, (have - prev[0]) / (now - prev[1])) if prev and now - prev[1] > 0.5 else (state.get("dl_speed") or 0)
    if not prev or now - prev[1] > 3:  # скорость - по разнице за последние секунды
        state["dl"], state["dl_speed"] = (have, now), speed
    return {"have": have, "total": total if known else None, "speed": round(speed)}


def health():
    try:
        with DIRECT.open(f"http://127.0.0.1:{SERVER_PORT}/health", timeout=1.5) as r:
            return json.loads(r.read())
    except Exception:
        return None


def watch():
    """Фоновая проверка «жив ли сервер» (оба движка), раз в секунду, и только когда сервер запускали. Сам запрос к выключенному серверу на Windows длится до двух секунд -
    если делать его внутри ответа вкладке, ответ не укладывается в её ожидание и она пишет «нет связи» (так и было: установка сообщала «пускатель не отвечает»)."""
    while True:
        state["hl"] = health() if state["proc"] else None
        moss_ctl.state["hl"] = moss_ctl.health() if moss_ctl.state["proc"] else None
        if (state["hl"] or {}).get("busy") or (moss_ctl.state["hl"] or {}).get("busy") or moss_ctl.training():
            state["seen"] = time.time()  # идёт озвучка или дообучение - сервер нужен
        if (state["proc"] or moss_ctl.state["proc"]) and time.time() - state["seen"] > IDLE_STOP:
            log(f"[пускатель] {IDLE_STOP // 60} минут никто не обращался (вкладка закрыта, озвучки нет) - выключаю серверы озвучки, видеокарта свободна")
            stop()
            moss_ctl.stop()
        time.sleep(1)


def server_state():
    proc = state["proc"]
    h = state.get("hl") if proc else None
    if h:
        return "on", h
    if proc is None:
        return "off", None
    if proc.poll() is None:
        return "starting", None
    return "crashed", None


def stop():
    proc = state["proc"]
    if proc and proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(10)
        except Exception:
            proc.kill()
    state["proc"] = state["hl"] = None
    log("[пускатель] сервер остановлен")


def start(model):
    if not DONE.exists():
        raise RuntimeError("сначала установите: кнопка «Установить»")
    stop()
    state["model"] = model if model in ("1.7B", "0.6B") else "1.7B"
    state["started"] = time.time()
    state["last"] = []
    state["boot"].clear()
    state["proc"] = spawn([VENV_PY, "server.py", "--model", state["model"], "--port", str(SERVER_PORT)], "сервер", keep=state["last"], boot=state["boot"])


def install():
    """Шаги установки по порядку; job.step / job.total - честный счёт шагов, подробности - в журнале."""
    gpu = shutil.which("nvidia-smi") is not None
    steps = [("создаю окружение Python", base_python() + ["-m", "venv", "--clear", "venv"]),
             ("обновляю pip", [VENV_PY, "-m", "pip", "install", "--upgrade", "pip"]),
             ("ставлю PyTorch" + (" для видеокарты NVIDIA" if gpu else " (видеокарты NVIDIA нет - для процессора)"),
              [VENV_PY, "-m", "pip", "install", "torch", "torchaudio"] + (["--index-url", "https://download.pytorch.org/whl/cu128"] if gpu else [])),
             ("ставлю модель озвучки и сервер", [VENV_PY, "-m", "pip", "install", "-r", "requirements.txt"])]
    job = state["job"] = {"kind": "install", "state": "run", "step": 0, "total": len(steps), "text": "", "error": ""}
    size = moss_ctl.slow(lambda: moss_ctl.dir_size(HERE / "venv"))  # сколько уже записано на диск: pip процентов не сообщает, а это - честная цифра
    try:
        state["meter"] = lambda: {"have": size(), "total": None, "label": "Установлено на диск"}
        stop()
        for i, (text, cmd) in enumerate(steps):
            job.update(step=i, text=text, at=time.time())
            if spawn(cmd, "установка").wait() != 0:
                raise RuntimeError(f"шаг «{text}» завершился с ошибкой - смотрите журнал")
        DONE.write_text(time.strftime("%Y-%m-%d %H:%M"), encoding="utf-8")
        job.update(step=len(steps), state="done", text="установлено")
    except Exception as e:
        job.update(state="fail", error=str(e))
        log(f"[установка] ОШИБКА: {e}")
    state["meter"] = None


def update(body):
    """Обновление программы из вкладки: новые файлы -> проверка -> замена -> перезапуск (launcher_update.py). Что работало - новый пускатель запустит снова."""
    if (state["job"] and state["job"]["state"] == "run") or (moss_ctl.state["job"] and moss_ctl.state["job"]["state"] == "run"):
        raise RuntimeError("идёт установка - дождитесь её конца")
    if moss_ctl.training():
        raise RuntimeError("идёт дообучение - обновление остановило бы его; дождитесь конца")
    launcher_update.apply(HERE, body.get("files"), log)
    again = (["--qwen", state["model"]] if state["proc"] and state["proc"].poll() is None else []) + (["--moss", moss_ctl.cfg().get("moss_model", "") or "-"] if moss_ctl.state["proc"] and moss_ctl.state["proc"].poll() is None else [])
    launcher_update.restart(HERE, again, lambda: (stop(), moss_ctl.stop()), log)


def resume(argv):
    """После обновления: запустить серверы, которые работали до него."""
    for flag, run in (("--qwen", start), ("--moss", lambda m: moss_ctl.start("" if m == "-" else m))):
        if flag in argv:
            try:
                run(argv[argv.index(flag) + 1])
            except Exception as e:
                log(f"[обновление] сервер {flag[2:]} снова запустить не удалось: {e}")


def status():
    st, h = server_state()
    busy = state["job"] and state["job"]["state"] == "run" and state.get("meter")
    return {"launcher": VERSION, "idle_stop": IDLE_STOP // 60, "here": str(HERE), "installed": DONE.exists(), "python": sys.version.split()[0], "gpu": shutil.which("nvidia-smi") is not None,
            "server": st, "model": state["model"], "seconds": round(time.time() - state["started"]) if state["proc"] else 0, "health": h, "job": moss_ctl.timed(state["job"]),
            "exit": state["proc"].poll() if state["proc"] else None, "last": state["last"], "boot": moss_ctl.booting(state["boot"]) if st == "starting" else None,
            "download": download_progress(state["model"]) if st == "starting" else moss_ctl.metered(state, state["meter"]) if busy else None, "moss": moss_ctl.status()}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        origin = self.headers.get("Origin", "")
        if ORIGIN.match(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Vary", "Origin")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.reply(200, {})

    def do_GET(self):
        url = urlparse(self.path)
        state["seen"] = time.time()  # вкладка открыта и спрашивает состояние - сервер не выключаем
        if url.path == "/status":
            return self.reply(200, status())
        if url.path == "/log":
            return self.reply(200, {"text": tail(int(parse_qs(url.query).get("n", ["200"])[0]))})
        self.reply(404, {"error": "нет такого адреса"})

    def do_POST(self):
        origin = self.headers.get("Origin", "")
        path = urlparse(self.path).path
        state["seen"] = time.time()
        # команды MOSS пишут на диск в указанную папку и запускают оттуда программы - их принимаем только с адресов самого Pithy (прод и превью проекта), а не с любого pith*.vercel.app
        if origin and not (moss_ctl.ORIGIN if path.startswith("/moss/") or path == "/update" else ORIGIN).match(origin):
            return self.reply(403, {"error": "этому сайту командовать нельзя"})
        size = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(size) or b"{}") if size else {}
        try:
            with lock:
                if path == "/install":
                    if state["job"] and state["job"]["state"] == "run":
                        raise RuntimeError("установка уже идёт")
                    threading.Thread(target=install, daemon=True).start()
                    time.sleep(0.2)
                elif path in ("/start", "/restart"):
                    start(body.get("model") or state["model"])
                elif path == "/stop":
                    stop()
                elif path.startswith("/moss/"):
                    moss_ctl.command(path[6:], body)
                elif path == "/update":
                    update(body)
                else:
                    return self.reply(404, {"error": "нет такой команды"})
            self.reply(200, status())
        except Exception as e:
            self.reply(400, {"error": str(e), **status()})


if __name__ == "__main__":
    if LOG.exists() and LOG.stat().st_size > 2_000_000:
        LOG.write_text(tail(2000) + "\n", encoding="utf-8")
    log(f"[пускатель] запущен, версия {VERSION}, Python {sys.version.split()[0]}")
    moss_ctl.bind(spawn=spawn, log=log, stop_qwen=stop, base_python=base_python, repo_total=repo_total)
    httpd = None
    for _ in range(30):  # после обновления из вкладки прежний пускатель ещё секунду держит порт
        try:
            httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
            break
        except OSError as e:
            err = e
            time.sleep(0.5)
    if httpd is None:
        log(f"[пускатель] порт {PORT} занят (пускатель уже запущен?): {err}")
        sys.exit(1)
    (HERE / "launcher.pid").write_text(str(__import__("os").getpid()))  # по нему install.py останавливает прежний пускатель при обновлении
    threading.Thread(target=watch, daemon=True).start()
    resume(sys.argv)
    httpd.serve_forever()
