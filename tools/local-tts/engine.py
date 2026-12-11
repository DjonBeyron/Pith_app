"""Движок локальной озвучки Pithy: Qwen3-TTS (Apache 2.0), клонирование голоса по образцу.

Голос = два файла в папке voices/: <имя>.wav (образец 10-25 секунд, чистая речь) и <имя>.txt (точный текст образца).
Язык реплики определяется сам: есть кириллица - Russian, иначе English.
"""
import io
import re
import wave
from pathlib import Path

import numpy as np
import torch

VOICES = Path(__import__("os").environ.get("PITHY_VOICES") or Path(__file__).parent / "voices")  # у MOSS пресеты лежат в его папке данных (moss_ctl.py)
MODELS = {"1.7B": "Qwen/Qwen3-TTS-12Hz-1.7B-Base", "0.6B": "Qwen/Qwen3-TTS-12Hz-0.6B-Base"}
DESIGN_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign"


def lang_of(text: str) -> str:
    return "Russian" if re.search("[а-яА-ЯёЁ]", text) else "English"


def load_kwargs() -> dict:
    """Видеокарта NVIDIA - быстро (bfloat16); без неё - процессор (медленно, но работает)."""
    if not torch.cuda.is_available():
        return {"device_map": "cpu", "dtype": torch.float32}
    kw = {"device_map": "cuda:0", "dtype": torch.bfloat16}
    try:
        import flash_attn  # noqa: F401  необязательное ускорение; на Windows ставится не всегда
        kw["attn_implementation"] = "flash_attention_2"
    except Exception:
        pass
    return kw


def voice_names() -> list:
    return sorted(p.stem for p in VOICES.glob("*.wav"))


class Engine:
    def __init__(self, size: str = "1.7B"):
        from qwen_tts import Qwen3TTSModel
        self.size = size
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = Qwen3TTSModel.from_pretrained(MODELS[size], **load_kwargs())
        self.prompts = {}

    def prompt(self, voice: str):
        """Образец голоса разбирается один раз и переиспользуется для всех реплик."""
        if voice not in self.prompts:
            wav, txt = VOICES / f"{voice}.wav", VOICES / f"{voice}.txt"
            if not wav.exists():
                raise FileNotFoundError(f"нет голоса «{voice}» - создайте его во вкладке «Озвучка ПК»")
            text = txt.read_text(encoding="utf-8").strip() if txt.exists() else ""
            # есть точный текст образца - полное клонирование (тембр и манера); нет - только тембр (хуже, но работает)
            self.prompts[voice] = self.model.create_voice_clone_prompt(ref_audio=str(wav), ref_text=text or None, x_vector_only_mode=not text)
        return self.prompts[voice]

    def forget(self, voice: str):
        self.prompts.pop(voice, None)

    def speak(self, text: str, voice: str, style: dict | None = None):
        """-> (numpy float32 моно, частота). style - параметры генерации (temperature, top_p, top_k, repetition_penalty); пусто - как у модели"""
        wavs, sr = self.model.generate_voice_clone(text=text, language=lang_of(text), voice_clone_prompt=self.prompt(voice), **(style or {}))
        return np.asarray(wavs[0], dtype=np.float32), int(sr)


def encode(samples: np.ndarray, sr: int):
    """-> (байты, тип). mp3, если установлен lameenc (файл в ~8 раз меньше), иначе wav."""
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes()
    try:
        import lameenc
        enc = lameenc.Encoder()
        enc.set_bit_rate(128); enc.set_in_sample_rate(sr); enc.set_channels(1); enc.set_quality(2)
        return bytes(enc.encode(pcm) + enc.flush()), "audio/mpeg"
    except Exception:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm)
        return buf.getvalue(), "audio/wav"
