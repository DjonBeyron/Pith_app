"""Две заплатки для MOSS-TTS на Windows и запуск его скриптов с ними: python moss_patch.py <скрипт MOSS> <его аргументы>.

1. torchaudio.load / save в новых версиях требуют torchcodec и установленный FFmpeg - на Windows это отдельная ручная установка. Подменяем их на soundfile
   (читает wav / mp3 / flac / ogg сам), и FFmpeg не нужен вовсе.
2. Полное дообучение модели на 4 млрд параметров не помещается в 32 ГБ видеопамяти. PITHY_FREEZE=0.5 замораживает нижнюю половину слоёв основной сети
   (учатся верхние слои и всё, что делает звук): памяти нужно заметно меньше, голос при этом перенимается. Это добавка Pithy, в MOSS-TTS её нет.
"""
import os
import runpy
import sys

import numpy as np
import soundfile as sf
import torch
import torchaudio


def _load(path, *a, **k):
    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    return torch.from_numpy(np.ascontiguousarray(data.T)), int(sr)


def _save(path, wav, sr, *a, **k):
    x = wav.detach().float().cpu().numpy()
    sf.write(str(path), x.T if x.ndim == 2 else x, int(sr))


def apply():
    torchaudio.load, torchaudio.save = _load, _save


def freeze(model, part: float):
    layers = getattr(getattr(model, "transformer", None), "layers", None)
    if layers is None or not hasattr(model, "local_transformer"):
        return  # это не сама модель озвучки (например, кодек звука)
    k = int(len(layers) * part)
    for layer in layers[:k]:
        layer.requires_grad_(False)
    live = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"[pithy] заморожено слоёв основной сети: {k} из {len(layers)}; учится параметров: {live / 1e9:.2f} млрд из {sum(p.numel() for p in model.parameters()) / 1e9:.2f} млрд", flush=True)


def freeze_hook():
    part = float(os.environ.get("PITHY_FREEZE") or 0)
    if part <= 0:
        return
    from transformers import AutoModel
    load = AutoModel.from_pretrained

    def patched(*a, **k):
        model = load(*a, **k)
        freeze(model, part)
        return model

    AutoModel.from_pretrained = patched


if __name__ == "__main__":
    apply()
    freeze_hook()
    try:  # обучение - тоже программа без окна: Windows режет ей скорость и сажает на экономные ядра (как было с озвучкой)
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        __import__("engine").full_speed()
    except Exception as e:
        print(f"[pithy] полную скорость процессора включить не удалось: {e!r}", flush=True)
    script = sys.argv[1]
    sys.argv = sys.argv[1:]
    sys.path.insert(0, os.path.dirname(os.path.abspath(script)))
    runpy.run_path(script, run_name="__main__")
