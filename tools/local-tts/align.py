"""Точные тайминги слов для рта и печати - как у ElevenLabs, но на своём компьютере («принудительное выравнивание»).

Текст реплики известен заранее, поэтому модель (wav2vec2, ~360 МБ, скачивается при первом вызове) речь не распознаёт, а только находит, где в звуке лежит
каждая буква. Точность - около 20 мс. Только английский (реплики Мии); русский текст, цифры, сбой - None: сервер берёт тайминги распознавателя, как раньше.
Работает на процессоре (реплика - доли секунды), видеокарту у озвучки не отнимает.
"""
import re

import numpy as np

MODEL = "facebook/wav2vec2-base-960h"
SR = 16000
TAIL = 0.3  # на сколько секунд, самое большее, конец слова тянется за последнюю букву
_state = None


def _load():
    global _state
    if _state is None:
        try:
            import torch
            from transformers import Wav2Vec2CTCTokenizer, Wav2Vec2ForCTC
            vocab = Wav2Vec2CTCTokenizer.from_pretrained(MODEL).get_vocab()
            _state = (torch, Wav2Vec2ForCTC.from_pretrained(MODEL).eval(), vocab)
            print("[align] модель выравнивания готова")
        except Exception as e:
            print(f"[align] недоступно (тайминги даст распознаватель): {e}")
            _state = False
    return _state or None


def letters_of(word: str) -> str:
    """Буквы слова, которые знает модель: латиница и апостроф, заглавными."""
    return re.sub(r"[^A-Z']", "", word.upper().replace("’", "'"))


def viterbi(emission: np.ndarray, tokens: list, blank: int = 0):
    """Лучший путь CTC: emission (кадры x знаки, логарифмы), tokens - номера знаков по порядку. -> [(первый кадр, кадр после последнего)] на знак | None."""
    T, n = emission.shape[0], len(tokens)
    states = [blank] * (2 * n + 1)
    states[1::2] = tokens
    S = len(states)
    if n == 0 or T < n:
        return None
    em = emission[:, states]  # кадры x состояния
    skip = np.zeros(S, dtype=bool)  # в знак можно прийти через знак, минуя паузу, если знаки разные
    skip[3::2] = [tokens[i] != tokens[i - 1] for i in range(1, n)]
    score = np.full(S, -np.inf)
    score[0], score[1] = em[0, 0], em[0, 1]
    back = np.zeros((T, S), dtype=np.int8)
    for t in range(1, T):
        cand = np.full((3, S), -np.inf)
        cand[0] = score
        cand[1, 1:] = score[:-1]
        cand[2, 2:] = np.where(skip[2:], score[:-2], -np.inf)
        back[t] = cand.argmax(0)
        score = cand.max(0) + em[t]
    s = S - 1 if score[S - 1] >= score[S - 2] else S - 2
    if not np.isfinite(score[s]):
        return None
    first, last = [None] * n, [None] * n
    for t in range(T - 1, -1, -1):
        if s % 2:
            k = s // 2
            first[k] = t
            if last[k] is None:
                last[k] = t + 1
        s -= back[t, s]
    return None if any(f is None for f in first) else list(zip(first, last))


def words_of(samples: np.ndarray, sr: int, text: str):
    """-> [{ w, t, e }] в секундах, по одному на слово текста (как на экране) | None (не английский, цифры, сбой)."""
    words = text.split()
    spelled = [letters_of(w) for w in words]
    if not words or re.search(r"[а-яА-ЯёЁ0-9]", text) or not any(spelled):
        return None
    state = _load()
    if not state:
        return None
    torch, model, vocab = state
    try:
        x = np.asarray(samples, dtype=np.float32)
        if x.ndim > 1:
            x = x.mean(axis=1)
        if sr != SR:
            x = np.interp(np.arange(0, len(x), sr / SR), np.arange(len(x)), x).astype(np.float32)
        x = (x - x.mean()) / (x.std() + 1e-7)
        with torch.inference_mode():
            emission = torch.log_softmax(model(torch.from_numpy(x)[None]).logits[0], dim=-1).numpy()
        tokens, owner = [], []  # знаки подряд и номер слова у каждого; между словами - разделитель «|»
        for i, sp in enumerate(spelled):
            if not sp:
                continue
            if tokens:
                tokens.append(vocab["|"])
                owner.append(-1)
            for ch in sp:
                tokens.append(vocab.get(ch, vocab["<unk>"]))
                owner.append(i)
        spans = viterbi(emission, tokens, vocab["<pad>"])
        if not spans:
            return None
        sec = len(x) / SR / emission.shape[0]  # секунд в кадре (~0.02)
        total = len(x) / SR
        out, prev = [], 0.0
        for i, w in enumerate(words):
            mine = [k for k, o in enumerate(owner) if o == i]
            if mine:
                t, e = spans[mine[0]][0] * sec, spans[mine[-1]][1] * sec
                # модель отмечает букву коротким всплеском в её начале: последний звук слова тянется дальше - до следующего знака, но не дольше TAIL (в тишине рот закроет громкость)
                e = min(spans[mine[-1] + 1][0] * sec if mine[-1] + 1 < len(spans) else total, e + TAIL)
            else:
                t, e = prev, prev + 0.01  # слово без букв («-») - точка на месте
            out.append({"w": w, "t": round(t, 3), "e": round(max(e, t + 0.01), 3)})
            prev = max(e, t)
        return out
    except Exception as e:
        print(f"[align] выравнивание не получилось: {e}")
        return None
