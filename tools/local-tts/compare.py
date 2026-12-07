"""Проба голоса: озвучить набор фраз (русские и английские) в папку out/ - послушать и сравнить с ElevenLabs.

  python compare.py pit            (голос voices/pit.wav, модель 1.7B)
  python compare.py pit 0.6B
  python compare.py mia 1.7B phrases.txt   (свои фразы, по одной в строке)
"""
import sys
import time
from pathlib import Path

import soundfile as sf

from engine import Engine

PHRASES = [
    "Задание: закажи пиццу для Ани и Тома. Аня любит сырную, Том — пепперони, возьми обе.",
    "Отлично! Ты сказал это сам, без подсказки.",
    "Не бойся ошибиться: Мия переспросит, как живой человек.",
    "Слово «both» значит «оба». Попробуй ещё раз.",
    "От торта откажись: ты экономишь.",
    "Hi! Welcome to Mikafe.",
    "A pizza for you? Small or large?",
    "We can do half and half. Both?",
    "I'm trying to save money.",
    "Here you go. Have a nice day!",
]

voice = sys.argv[1] if len(sys.argv) > 1 else "pit"
size = sys.argv[2] if len(sys.argv) > 2 else "1.7B"
phrases = [l.strip() for l in Path(sys.argv[3]).read_text(encoding="utf-8").splitlines() if l.strip()] if len(sys.argv) > 3 else PHRASES
out = Path(__file__).parent / "out" / f"{voice}-{size}"
out.mkdir(parents=True, exist_ok=True)
eng = Engine(size)
for i, text in enumerate(phrases, 1):
    t0 = time.time()
    samples, sr = eng.speak(text, voice)
    sf.write(out / f"{i:02d}.wav", samples, sr)
    print(f"{i:02d}.wav  {len(samples) / sr:.1f} c звука за {time.time() - t0:.1f} c  {text}")
print(f"Готово: {out}")
