import { useState } from 'react'
import { ttsEngine, setTtsEngine } from '../../../shared/lib/localTtsApi.js'
import TtsPick from '../../../shared/ui/TtsPick.jsx'

// «Озвучка ПК» → «Чем озвучивать во всех редакторах»: ElevenLabs или свой компьютер — одним из двух движков (Квин — Qwen3-TTS, MOSS — MOSS-TTS v1.5, 48 кГц).
// Выбор действует на этом устройстве: уроки, сцены, слова, финал. У каждого движка свои голоса Пита и Мии (назначаются в его «Голосах»).
export default function LocalTtsProvider({ onPick = () => {} }) {
  const [at, setAt] = useState(ttsEngine)
  const pick = id => { setTtsEngine(id); setAt(id); onPick(id) }
  return (
    <section className="aspBlock" data-testid="ltt-provider">
      <h3 className="aspH">Чем озвучивать во всех редакторах</h3>
      <div className="aspRow">
        <TtsPick at={at} onPick={pick} />
        <span className="aspHint">Выбор действует на этом устройстве: уроки, сцены, слова, финал.</span>
      </div>
    </section>
  )
}
