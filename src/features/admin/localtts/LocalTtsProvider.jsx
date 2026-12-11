import { useState } from 'react'
import { ttsProvider, setTtsProvider, localEngine, setLocalEngine } from '../../../shared/lib/localTtsApi.js'

const OPTIONS = [['eleven', 'ElevenLabs'], ['qwen', 'Мой ПК · Квин'], ['moss', 'Мой ПК · MOSS']]

// «Озвучка ПК» → «Чем озвучивать во всех редакторах»: ElevenLabs или свой компьютер — одним из двух движков (Квин — Qwen3-TTS, MOSS — MOSS-TTS v1.5, 48 кГц).
// Выбор действует на этом устройстве: уроки, сцены, слова, финал. У каждого движка свои голоса Пита и Мии (назначаются в его «Голосах»).
export default function LocalTtsProvider({ onPick = () => {} }) {
  const [at, setAt] = useState(() => (ttsProvider() === 'local' ? localEngine() : 'eleven'))
  const pick = id => { setTtsProvider(id === 'eleven' ? 'eleven' : 'local'); if (id !== 'eleven') setLocalEngine(id); setAt(id); onPick(id) }
  return (
    <section className="aspBlock" data-testid="ltt-provider">
      <h3 className="aspH">Чем озвучивать во всех редакторах</h3>
      <div className="aspRow">
        {OPTIONS.map(([id, name]) => <button key={id} type="button" className={at === id ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => pick(id)} data-testid={id === 'qwen' ? 'ltt-pick-local' : `ltt-pick-${id}`}>{name}</button>)}
        <span className="aspHint">Выбор действует на этом устройстве: уроки, сцены, слова, финал.</span>
      </div>
    </section>
  )
}
