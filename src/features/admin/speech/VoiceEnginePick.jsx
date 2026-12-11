import { useState } from 'react'
import TtsPick from '../../../shared/ui/TtsPick.jsx'
import { ttsEngine, setTtsEngine, TTS_ENGINE_NAMES } from '../../../shared/lib/localTtsApi.js'

// «Чем озвучивать» рядом с кнопками массовой озвучки (таблицы «Озвучка Пита / Мии», репетиция): тот же выбор на этом устройстве, что в «Озвучка ПК» и в блоке озвучки финала (DialogVoiceBlock.jsx);
// generateSpeech сам уходит на выбранный движок. Сервер ПК проверяется в блоке финала и в «Озвучка ПК» — здесь только выбор и подпись.
export default function VoiceEnginePick({ onPick = () => {} }) {
  const [engine, setEngine] = useState(ttsEngine)
  return (
    <span className="rvEngine" data-testid="rv-engine">
      <span className="rhpHint">Озвучивать:</span>
      <TtsPick at={engine} onPick={id => { setTtsEngine(id); setEngine(id); onPick(id) }} />
      {engine !== 'eleven' && <span className="rhpHint" data-testid="rv-engine-note">{TTS_ENGINE_NAMES[engine]}: сервер должен быть запущен (Админка → «Озвучка ПК»)</span>}
    </span>
  )
}

/** Пометка для confirm: расход символов бывает только у ElevenLabs; с ПК — пусто */
export const spendNote = (engine = ttsEngine()) => (engine === 'eleven' ? ', тратит символы ElevenLabs' : '')
