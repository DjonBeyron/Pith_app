import { useState } from 'react'
import TtsPick from '../../../../shared/ui/TtsPick.jsx'
import { ttsEngine, setTtsEngine } from '../../../../shared/lib/localTtsApi.js'

// Режим и движок «Озвучить всё» (часть VoiceAllDialog): «Только недостающее» / «Переозвучить всё заново»
// и чем озвучивать (ElevenLabs / Мой ПК · Квин / Мой ПК · MOSS — тот же выбор на устройстве, что в «Озвучка ПК»;
// generateSpeech сам уходит на выбранный). При «заново» — предупреждение: прежние файлы заменятся и удалятся с сервера.
export default function VoiceAllMode({ force, onForce }) {
  const [engine, setEngine] = useState(ttsEngine)
  return (
    <>
      <div className="scbVoiceSetsPick" role="radiogroup" aria-label="Режим озвучки">
        <span className="scbSub">Режим:</span>
        <label className="scCheck"><input type="radio" name="scb-voice-mode" checked={!force} onChange={() => onForce(false)} /> Только недостающее</label>
        <label className="scCheck"><input type="radio" name="scb-voice-mode" checked={!!force} onChange={() => onForce(true)} /> Переозвучить всё заново</label>
      </div>
      <div className="scbVoiceSetsPick" role="group" aria-label="Чем озвучивать">
        <span className="scbSub">Чем озвучивать:</span>
        <TtsPick at={engine} onPick={id => { setTtsEngine(id); setEngine(id) }} />
      </div>
      {force && <p className="scbVoiceErr" role="alert">Прежняя озвучка всех выбранных реплик будет заменена новой, старые файлы удалятся с сервера (если на них не ссылается другая реплика). Озвучка расходует квоту.</p>}
    </>
  )
}
