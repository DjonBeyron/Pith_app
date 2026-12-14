"""Движок MOSS-TTS Local Transformer v1.5 (4 млрд параметров, звук 48 кГц, Apache 2.0): клонирование голоса по образцу.

Голос - файл <код>.wav в папке данных MOSS (data/voices). Текст образца этой модели не нужен: она слушает только сам звук.
model - пусто (базовая модель с Hugging Face) или путь к дообученной (data/models/<имя>/checkpoint-...).
"""
import importlib.util
import re
import time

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
        print("@этап 2/4 загружаю кодек звука", flush=True)
        self.processor = AutoProcessor.from_pretrained(self.name, trust_remote_code=True, codec_weight_dtype="fp32", codec_compute_dtype="bf16" if self.device == "cuda" else "fp32")
        self.processor.audio_tokenizer = self.processor.audio_tokenizer.to(self.device)
        print("@этап 3/4 загружаю модель в видеокарту (читаю с диска около 9 ГБ)", flush=True)
        self.model = AutoModel.from_pretrained(self.name, trust_remote_code=True, dtype=dtype, attn_implementation=attn).to(self.device)
        self.model.eval()
        self.sr = int(self.processor.model_config.sampling_rate)
        self._fps = {}

    def sample(self, voice: str) -> str:
        wav = VOICES / f"{voice}.wav"
        if not wav.exists():
            raise FileNotFoundError(f"нет голоса «{voice}» - создайте его во вкладке «Озвучка ПК» → MOSS")
        return str(wav)

    def warm(self, voice: str):
        """Модель разбирает образец (кодек превращает звук в свои коды): сразу видно, годится ли запись."""
        with torch.no_grad():
            self.processor.encode_audios_from_path(self.sample(voice))

    def fps(self, voice: str) -> float:
        """Сколько кадров кода в секунде звука - меряем на образце голоса (кадры кодека / длина записи), один раз на голос. Не вышло - 12,5 (так у кодека MOSS)."""
        if voice not in self._fps:
            try:
                import soundfile as sf
                codes = self.processor.encode_audios_from_path(self.sample(voice))
                codes = codes[0] if isinstance(codes, (list, tuple)) else codes
                rate = max(codes.shape) / sf.info(self.sample(voice)).duration
                self._fps[voice] = rate if 5 <= rate <= 100 else 12.5
            except Exception as e:
                print(f"[moss] частоту кадров измерить не удалось ({e!r}) - считаю 12,5")
                self._fps[voice] = 12.5
        return self._fps[voice]

    def speak(self, text: str, voice: str, style: dict | None = None):
        """-> (numpy float32 моно, частота 48000). style - параметры генерации (audio_temperature, audio_top_p, ...); пусто - как у модели.
        Потолок длины - по тексту: модель иногда «не останавливается» и говорит до общего потолка (минуты счёта; жалоба владельца 2026-12-14 «то быстро, то 5 минут») -
        тогда пробуем ещё раз. Каждая попытка пишется в журнал: сколько ушло на подготовку образца и на саму модель."""
        with torch.no_grad():
            rate = self.fps(voice)
            cap_s = max(8.0, len(text) / 12 * 2.5 + 5)  # медленная речь ~12 знаков в секунду, запас в 2,5 раза
            cap = min(4096, int(cap_s * rate))
            for attempt in (1, 2):
                t0 = time.time()
                msg = self.processor.build_user_message(text=text, reference=[self.sample(voice)], language=lang_of(text))
                batch = self.processor([[msg]], mode="generation")
                t1 = time.time()
                out = self.model.generate(input_ids=batch["input_ids"].to(self.device), attention_mask=batch["attention_mask"].to(self.device), max_new_tokens=cap, do_sample=True,
                                          **{**STYLE, **(style or {})})
                t2 = time.time()
                message = self.processor.decode(out)[0]
                if message is None:
                    raise RuntimeError("модель не вернула звук")
                audio = message.audio_codes_list[0].detach().float().cpu().numpy()  # [каналы, отсчёты], стерео
                audio = np.ascontiguousarray(audio.mean(axis=0) if audio.ndim == 2 else audio, dtype=np.float32)
                secs, full = len(audio) / self.sr, len(audio) / self.sr >= cap / rate * 0.93
                print(f"[moss] попытка {attempt}: вход {batch['input_ids'].shape[1]} кадров (образец + текст {len(text)} зн.), подготовка {t1 - t0:.1f} c, модель {t2 - t1:.1f} c, "
                      f"разбор {time.time() - t2:.1f} c -> звук {secs:.1f} c; потолок {cap / rate:.0f} c ({cap} кадров, {rate:.1f} кадр/с){' - УПЁРЛАСЬ В ПОТОЛОК' if full else ''}", flush=True)
                if not full:
                    break
                if attempt == 1:
                    print("[moss] модель не остановилась сама - озвучиваю ещё раз", flush=True)
        return audio, self.sr
