"""Движок MOSS-TTS Local Transformer v1.5 (4 млрд параметров, звук 48 кГц, Apache 2.0): клонирование голоса по образцу.

Голос - файл <код>.wav в папке данных MOSS (data/voices). Текст образца этой модели не нужен: она слушает только сам звук.
model - пусто (базовая модель с Hugging Face) или путь к дообученной (data/models/<имя>/checkpoint-...).
"""
import importlib.util
import re

import numpy as np
import torch

import moss_patch
from engine import VOICES

BASE = "OpenMOSS-Team/MOSS-TTS-Local-Transformer-v1.5"
STYLE = {"audio_temperature": 1.7, "audio_top_p": 0.8, "audio_top_k": 25, "audio_repetition_penalty": 1.0}  # как в примерах MOSS-TTS


def lang_of(text: str) -> str:
    return "Russian" if re.search("[а-яА-ЯёЁ]", text) else "English"


class Engine:
    def __init__(self, model: str = ""):
        from transformers import AutoModel, AutoProcessor
        moss_patch.apply()
        torch.backends.cuda.enable_cudnn_sdp(False)  # как в примерах MOSS-TTS: этот вариант внимания на части связок CUDA / PyTorch сломан
        self.name = model or BASE
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        dtype = torch.bfloat16 if self.device == "cuda" else torch.float32
        attn = "flash_attention_2" if self.device == "cuda" and importlib.util.find_spec("flash_attn") else "sdpa" if self.device == "cuda" else "eager"
        self.processor = AutoProcessor.from_pretrained(self.name, trust_remote_code=True, codec_weight_dtype="fp32", codec_compute_dtype="bf16" if self.device == "cuda" else "fp32")
        self.processor.audio_tokenizer = self.processor.audio_tokenizer.to(self.device)
        self.model = AutoModel.from_pretrained(self.name, trust_remote_code=True, dtype=dtype, attn_implementation=attn).to(self.device)
        self.model.eval()
        self.sr = int(self.processor.model_config.sampling_rate)

    def sample(self, voice: str) -> str:
        wav = VOICES / f"{voice}.wav"
        if not wav.exists():
            raise FileNotFoundError(f"нет голоса «{voice}» - создайте его во вкладке «Озвучка ПК» → MOSS")
        return str(wav)

    def warm(self, voice: str):
        """Модель разбирает образец (кодек превращает звук в свои коды): сразу видно, годится ли запись."""
        with torch.no_grad():
            self.processor.encode_audios_from_path(self.sample(voice))

    def speak(self, text: str, voice: str, style: dict | None = None):
        """-> (numpy float32 моно, частота 48000). style - параметры генерации (audio_temperature, audio_top_p, ...); пусто - как у модели"""
        msg = self.processor.build_user_message(text=text, reference=[self.sample(voice)], language=lang_of(text))
        batch = self.processor([[msg]], mode="generation")
        with torch.no_grad():
            out = self.model.generate(input_ids=batch["input_ids"].to(self.device), attention_mask=batch["attention_mask"].to(self.device), max_new_tokens=4096, do_sample=True,
                                      **{**STYLE, **(style or {})})
        message = self.processor.decode(out)[0]
        if message is None:
            raise RuntimeError("модель не вернула звук")
        audio = message.audio_codes_list[0].detach().float().cpu().numpy()  # [каналы, отсчёты], стерео
        return np.ascontiguousarray(audio.mean(axis=0) if audio.ndim == 2 else audio, dtype=np.float32), self.sr
