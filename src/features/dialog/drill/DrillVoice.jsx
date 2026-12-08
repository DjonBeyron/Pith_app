import { useState } from 'react'
import DrillVoiceRow from './DrillVoiceRow.jsx'
import DrillLinesRow from './DrillLinesRow.jsx'
import { drillOf } from './dialogDrill.js'

// Редактор финала → озвучка → вся «Репетиция заказа» одним блоком (владелец 2026-12-08: «одной кнопкой тоже»): кнопка сверху озвучивает всё недостающее по очереди —
// сначала слова, смыслы и фразы (DrillVoiceRow), потом реплики Пита (DrillLinesRow). Ниже — оба блока: каждую запись можно послушать и озвучить отдельно.
export default function DrillVoice({ dialog }) {
  const [tick, setTick] = useState({ words: 0, lines: 0 })
  const [busy, setBusy] = useState(false)
  return (
    <>
      {drillOf(dialog) && (
        <div className="aspRow" data-testid="drill-voice-all">
          <button type="button" className="aspSay" disabled={busy} onClick={() => { setBusy(true); setTick(t => ({ ...t, words: t.words + 1 })) }}>{busy ? 'Озвучиваю репетицию…' : '🎙 Озвучить всю репетицию (всё недостающее)'}</button>
        </div>
      )}
      <DrillVoiceRow dialog={dialog} allTick={tick.words} onAllDone={() => setTick(t => ({ ...t, lines: t.lines + 1 }))} />
      <DrillLinesRow dialog={dialog} allTick={tick.lines} onAllDone={() => setBusy(false)} />
    </>
  )
}
