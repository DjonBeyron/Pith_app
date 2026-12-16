"""Дообучение MOSS-TTS на своём голосе: набор фраз (data/datasets/<имя>) -> дообученная модель (data/models/<имя>/checkpoint-epoch-N).

Запускается пускателем отдельным процессом из окружения MOSS. Идёт по официальной схеме MOSS-TTS v1.5 (repo/moss_tts_local_v1.5/finetuning):
список фраз -> prepare_data.py (звук в коды кодека) -> sft.py (обучение). Ход пишет в progress.json - его читает пускатель, вкладка показывает полосу.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--home", required=True)
ap.add_argument("--dataset", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--epochs", type=int, default=3)
ap.add_argument("--lr", type=float, default=2e-5)
ap.add_argument("--depth", default="medium", choices=["light", "medium", "full"])
ap.add_argument("--ref", default="")
args = ap.parse_args()

HERE, HOME = Path(__file__).parent, Path(args.home)
FT = HOME / "repo" / "moss_tts_local_v1.5" / "finetuning"
SET, OUT, VOICES = HOME / "data" / "datasets" / args.dataset, HOME / "data" / "models" / args.name, HOME / "data" / "voices"
MODEL, CODEC = "OpenMOSS-Team/MOSS-TTS-Local-Transformer-v1.5", "OpenMOSS-Team/MOSS-Audio-Tokenizer-v2"
FREEZE = {"light": "0.75", "medium": "0.5", "full": "0"}  # какая доля нижних слоёв основной сети не учится (moss_patch.py)
STEP_S = re.compile(r"step_time=([\d.]+)s")
FULL_NEEDS_GB = 44  # полное обучение 4 млрд параметров: веса 8 ГБ + градиенты 8 + память оптимизатора 16 + работа - в 32 ГБ не помещается
STEP = re.compile(r"epoch=(\d+) step=(\d+)/(\d+) loss=([\d.]+|nan|inf).*?eta=(\S+)")
state = {"state": "run", "stage": "", "step": 0, "total": 0, "epoch": 0, "epochs": args.epochs, "loss": None, "eta": "", "error": "", "started": time.strftime("%Y-%m-%d %H:%M"),
         "dataset": args.dataset, "depth": args.depth, "clips": 0}
TQDM = re.compile(r"(\d+)/(\d+) \[")  # полоса tqdm у подготовки данных: «12/30 [00:41<...»
tail = []


def save(**patch):
    """Ход в progress.json. Пишем во временный файл и подменяем: пускатель читает файл раз в секунду и не должен застать его наполовину записанным (полоса во вкладке мигала).
    at - когда начался текущий этап (вкладка показывает, сколько он идёт)."""
    if patch.get("stage") and patch["stage"] != state.get("stage"):
        patch["at"] = time.time()
    state.update(patch)
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / "progress.tmp"
    tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    for _ in range(5):
        try:
            tmp.replace(OUT / "progress.json")
            return
        except OSError:  # Windows: файл в этот миг читает пускатель
            time.sleep(0.05)


def vram():
    """-> (занято ГБ, всего ГБ) видеопамяти по nvidia-smi; не вышло - None."""
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,memory.total", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5,
                             creationflags=0x08000000 if sys.platform == "win32" else 0).stdout.split("\n")[0].split(",")
        return round(int(out[0]) / 1024, 1), round(int(out[1]) / 1024, 1)
    except Exception:
        return None


def watch_vram(stop):
    """Пока идёт обучение, раз в 5 с пишет в ход занятую видеопамять. Память занята под завязку и шаг идёт дольше 20 с - Windows подменяет видеопамять обычной,
    обучение идёт в десятки раз медленнее (журнал владельца 2026-12-15: «Полное» на 32 ГБ - 65 с на шаг)."""
    told = False
    while not stop.wait(5):
        v = vram()
        if not v:
            return
        state["vram"] = list(v)
        state["tight"] = bool(v[0] >= v[1] * 0.95 and (state.get("step_s") or 0) > 20)
        if state["tight"] and not told:
            told = True
            print(f"[pithy] ВИДЕОПАМЯТЬ ПЕРЕПОЛНЕНА: занято {v[0]} из {v[1]} ГБ, шаг {state.get('step_s')} c - обучение идёт во много раз медленнее. Остановите и выберите глубину меньше.", flush=True)


def lang_of(text: str) -> str:
    return "Russian" if re.search("[а-яА-ЯёЁ]", text) else "English"


def reference(clips: list) -> Path:
    """Образец голоса, общий для всех фраз: выбранный пресет или самая длинная фраза набора не длиннее 15 с (она же сохраняется пресетом - им потом и озвучивать)."""
    if args.ref and (VOICES / f"{args.ref}.wav").exists():
        return VOICES / f"{args.ref}.wav"
    best = max((c for c in clips if c["seconds"] <= 15), key=lambda c: c["seconds"], default=clips[0])
    code = f"{args.name}-ref"
    VOICES.mkdir(parents=True, exist_ok=True)
    shutil.copy(SET / best["file"], VOICES / f"{code}.wav")
    (VOICES / f"{code}.txt").write_text(best["text"], encoding="utf-8")
    (VOICES / f"{code}.json").write_text(json.dumps({"title": f"Образец для «{args.name}»", "source": "дообучение", "created": time.strftime("%Y-%m-%d %H:%M")}, ensure_ascii=False), encoding="utf-8")
    return VOICES / f"{code}.wav"


def run(script: str, opts: list, env_extra=None, batches=0, work=""):
    """Скрипт MOSS через moss_patch.py (звук читается без FFmpeg; заморозка слоёв). Строки хода обучения разбираются в progress.json."""
    import os
    cmd = [sys.executable, str(HERE / "moss_patch.py"), str(FT / script)] + [str(o) for o in opts]
    print("$", " ".join(cmd), flush=True)
    tail.clear()
    proc = subprocess.Popen(cmd, cwd=FT.parent.parent, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", env={**os.environ, **(env_extra or {})})
    last = 0.0
    for raw in proc.stdout:
        for line in re.split(r"[\r\n]+", raw):
            if not line.strip():
                continue
            print(line, flush=True)
            tail.append(line.strip()[:300])
            del tail[:-12]
            m = STEP.search(line)
            q = None if m else TQDM.search(line)
            if m and STEP_S.search(line):
                state["step_s"] = float(STEP_S.search(line)[1])
            if m and time.time() - last > 1:
                last = time.time()
                save(stage=work, epoch=int(m[1]) + 1, step=int(m[2]), total=int(m[3]), loss=None if m[4] in ("nan", "inf") else float(m[4]), eta=m[5], unit="шагов обучения")
            elif q and batches and int(q[2]) == batches and time.time() - last > 1:  # только полоса самих фраз: у загрузки весов и файлов модели свои «N/M» - их за ход не считаем
                last = time.time()
                save(stage=work, step=int(q[1]), total=batches, unit="пачек фраз")
    if proc.wait() != 0:
        raise RuntimeError("\n".join(tail[-8:]) or f"{script} завершился с ошибкой")


def main():
    save(stage="готовлю список фраз")
    clips = [c for c in json.loads((SET / "clips.json").read_text(encoding="utf-8"))["clips"] if not c.get("skip") and c.get("text", "").strip()]
    if len(clips) < 20:
        raise RuntimeError(f"в наборе всего {len(clips)} фраз с текстом - нужно хотя бы 20 (лучше 100 и больше)")
    ref = reference(clips)
    raw, coded = OUT / "train_raw.jsonl", OUT / "train_with_codes.jsonl"
    raw.write_text("".join(json.dumps({"audio": str(SET / c["file"]), "text": c["text"], "language": lang_of(c["text"]), "ref_audio": str(ref)}, ensure_ascii=False) + "\n" for c in clips), encoding="utf-8")
    save(stage="загружаю кодек звука (этап без счётчика)", clips=len(clips), step=0, total=0)
    run("prepare_data.py", ["--model-path", MODEL, "--codec-path", CODEC, "--codec-weight-dtype", "fp32", "--codec-compute-dtype", "bf16", "--device", "auto", "--batch-size", 4,
                            "--input-jsonl", raw, "--output-jsonl", coded], batches=-(-len(clips) // 4), work="превращаю звук фраз в коды модели")
    save(stage="загружаю модель в видеокарту для обучения (этап без счётчика)", step=0, total=0)
    depth, gpu = args.depth, vram()
    if depth == "full" and gpu and gpu[1] < FULL_NEEDS_GB:  # не даём начать обучение, которое заведомо уйдёт в подмену видеопамяти обычной
        depth = "medium"
        print(f"[pithy] «Полное» обучение не помещается в {gpu[1]} ГБ видеопамяти (нужно от {FULL_NEEDS_GB}) - учу как «Среднее»: верхняя половина сети", flush=True)
        save(depth="medium", note=f"«Полное» не помещается в {gpu[1]} ГБ видеопамяти — обучение идёт как «Среднее»")
    stop = threading.Event()
    threading.Thread(target=watch_vram, args=(stop,), daemon=True).start()
    run("sft.py", ["--model-path", MODEL, "--codec-path", CODEC, "--codec-weight-dtype", "fp32", "--codec-compute-dtype", "bf16", "--train-jsonl", coded, "--output-dir", OUT,
                   "--per-device-batch-size", 1, "--gradient-accumulation-steps", 8 if len(clips) >= 400 else 4, "--learning-rate", args.lr, "--warmup-ratio", 0, "--lr-scheduler-type", "constant",
                   "--num-epochs", args.epochs, "--mixed-precision", "bf16", "--channelwise-loss-weight", "1,32", "--gradient-checkpointing", "--skip-nonfinite-batches"],
        {"PITHY_FREEZE": FREEZE[depth]}, work="обучаю модель")
    stop.set()
    if (OUT / f"checkpoint-epoch-{args.epochs}").exists():  # «последняя» - копия модели последней эпохи: вторые ~9 ГБ не нужны
        shutil.rmtree(OUT / "checkpoint-last", ignore_errors=True)
    save(state="done", stage="готово", ref=ref.stem, step=state["total"])


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"ОШИБКА: {e!r}", flush=True)
        save(state="fail", error=str(e)[-1500:])
        sys.exit(1)
