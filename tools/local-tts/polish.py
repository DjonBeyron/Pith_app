"""Доводка готового звука (без модели, только numpy): яркость и громкость.

Модель отдаёт звук 24 кГц - выше 12 кГц в нём ничего нет, поэтому рядом с оригиналом (44-48 кГц) голос кажется приглушённым.
Вернуть несуществующие частоты нельзя, но можно приподнять верх (3-12 кГц) и выровнять громкость по пику.
"""
import difflib
import re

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


def squeeze(samples: np.ndarray, sr: int, max_pause: float = 0.3, floor_db: float = -38.0):
    """Паузы длиннее max_pause секунд сжимает до max_pause (серединка тишины вырезается, края сшиваются плавно); тишину в начале и конце - до 0,15 с.
    -> (звук, сколько секунд убрано). Модель клонирования копирует манеру образца: в образце с длинными паузами между дублями она и сама тянет паузы у знаков препинания."""
    x = np.asarray(samples, dtype=np.float32)
    hop = int(sr * 0.02)
    n = len(x) // hop
    if n < 10 or max_pause <= 0:
        return x, 0.0
    rms = np.sqrt(np.mean(x[:n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    quiet = rms < max(float(rms.max()), 1e-6) * 10 ** (floor_db / 20)
    out, i, fade = [], 0, int(sr * 0.01)
    while i < n:
        j = i
        while j < n and quiet[j] == quiet[i]:
            j += 1
        a, b = i * hop, (len(x) if j == n else j * hop)
        keep = int(sr * (0.15 if i == 0 or j == n else max_pause))
        if quiet[i] and b - a > keep + 2 * fade:
            head, tail_ = x[a:a + keep // 2].copy(), x[b - (keep - keep // 2):b].copy()
            if i == 0:
                head = head[:0]
                tail_ = x[b - keep:b].copy()
            elif j == n:
                head, tail_ = x[a:a + keep].copy(), tail_[:0]
            if len(head) > fade and len(tail_) > fade:
                head[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
                tail_[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
            out += [head, tail_]
        else:
            out.append(x[a:b])
        i = j
    y = np.concatenate(out) if out else x
    return y.astype(np.float32), (len(x) - len(y)) / sr


def _norm(word: str) -> str:
    return re.sub(r"[^a-zа-яё0-9]", "", str(word).lower())


def trim_tail(samples: np.ndarray, sr: int, text: str, heard: list):
    """Обрезает «бормотание» после текста: модель иногда не останавливается и после реплики говорит случайные слоги (жалоба владельца 2026-12-15, финал, «I'm trying to please both»).
    heard - что расслышал распознаватель: [{ w, t, e }]. Находим в нём последнее слово текста и режем звук в самом тихом месте сразу за ним.
    -> (звук, сколько секунд убрано, лишние слова строкой). Не уверены, где конец текста, - ничего не трогаем."""
    x = np.asarray(samples, dtype=np.float32)
    want = [w for w in map(_norm, text.split()) if w]
    got = [(_norm(h.get("w", "")), h) for h in heard or []]
    got = [g for g in got if g[0]]
    if not want or not got:
        return x, 0.0, ""
    pos, last, last_k, hit = 0, -1, -1, 0
    for k, w in enumerate(want):
        for i in range(pos, min(pos + 4, len(got))):
            if got[i][0] == w or difflib.SequenceMatcher(None, got[i][0], w).ratio() >= 0.7:
                pos, last, last_k, hit = i + 1, i, k, hit + 1
                break
    miss = len(want) - 1 - last_k  # сколько слов текста в конце не узнано: одно простим (распознаватель мог ослышаться) - считаем им следующее услышанное
    if hit < max(1, 0.6 * len(want)) or miss > 1 or last + miss >= len(got):
        return x, 0.0, ""
    end = last + miss
    stop = float(got[end][1].get("e") or 0)
    if stop <= 0 or len(x) / sr - stop < 0.8:
        return x, 0.0, ""
    lim = min(stop + 0.6, float(got[end + 1][1].get("t") or stop) if end + 1 < len(got) else stop + 0.6)
    hop, a = int(sr * 0.02), int((stop + 0.04) * sr)
    n = max(0, (int(lim * sr) - a) // hop)
    cut = a + (int(np.argmin([np.mean(x[a + i * hop:a + (i + 1) * hop] ** 2) for i in range(n)])) * hop + hop // 2 if n else 0)
    y, fade = x[:cut].copy(), min(int(sr * 0.04), cut)
    y[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    return y, (len(x) - len(y)) / sr, " ".join(g[1].get("w", "") for g in got[end + 1:])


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
