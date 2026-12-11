"""Доводка готового звука (без модели, только numpy): яркость и громкость.

Модель отдаёт звук 24 кГц - выше 12 кГц в нём ничего нет, поэтому рядом с оригиналом (44-48 кГц) голос кажется приглушённым.
Вернуть несуществующие частоты нельзя, но можно приподнять верх (3-12 кГц) и выровнять громкость по пику.
"""
import numpy as np

SHELF_HZ = 3500   # откуда начинается подъём верхних частот
PEAK = 0.89       # громкость: пик на -1 дБ


def polish(samples: np.ndarray, sr: int, bright: float = 0.0, loud: bool = True) -> np.ndarray:
    """bright - подъём верха в дБ (0 - не трогать, 3-6 - заметно ярче); loud - выровнять громкость по пику."""
    x = np.asarray(samples, dtype=np.float32)
    bright = float(min(max(bright or 0.0, 0.0), 12.0))
    if bright > 0 and len(x) > 64:
        spec = np.fft.rfft(x)
        freq = np.fft.rfftfreq(len(x), 1.0 / sr)
        weight = 1.0 / (1.0 + (SHELF_HZ / np.maximum(freq, 1.0)) ** 2)  # плавно: 0 на низах, 1 на верхах
        spec *= 1.0 + (10 ** (bright / 20.0) - 1.0) * weight
        x = np.fft.irfft(spec, len(x)).astype(np.float32)
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if loud and peak > 1e-4:
        x = x * (PEAK / peak)
    elif peak > 1.0:
        x = x / peak  # после подъёма верха не даём клиппинга
    return x.astype(np.float32)


def clean_style(temperature=None, top_p=None, top_k=None, repetition_penalty=None) -> dict:
    """Параметры генерации в безопасных пределах; None - как у модели по умолчанию."""
    out = {}
    if temperature is not None:
        out["temperature"] = float(min(max(temperature, 0.3), 1.5))
    if top_p is not None:
        out["top_p"] = float(min(max(top_p, 0.3), 1.0))
    if top_k is not None:
        out["top_k"] = int(min(max(top_k, 5), 100))
    if repetition_penalty is not None:
        out["repetition_penalty"] = float(min(max(repetition_penalty, 1.0), 1.5))
    return out
