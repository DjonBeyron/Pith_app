import { useEffect } from 'react'
import DialogMia from './DialogMia.jsx'
import DialogListener from './DialogListener.jsx'
import PitCall from './PitCall.jsx'
import DialogLights from './DialogLights.jsx'
import { useDialogRun } from './useDialogRun.js'
import { turnOf } from '../engine/dialogDirector.js'
import '../../../styles/dialog-screen.css'

// Экран финала-диалога: сцена с Мией на весь экран; кружок Пита «на созвоне» со своими репликами; снизу панель микрофона. Пока говорит
// Мия или Пит — панель уезжает вниз (не перебивать), когда очередь реплик закончилась — выезжает. Три огонька подсказок и кнопки «Ещё раз» /
// «Пит, помоги» — над панелью. dialog — JSON pit-dialog; onDone(summary) — диалог закончен (огоньки, самостоятельность, замечание для разбора).
export default function DialogScreen({ dialog, seed = 0, allowTyping = false, onDone, onClose }) {
  const run = useDialogRun(dialog, { seed })
  const { phase, line, summary } = run
  useEffect(() => { if (summary) onDone?.(summary, run.log) }, [summary]) // eslint-disable-line react-hooks/exhaustive-deps
  const listening = phase === 'listening'
  const coach = phase === 'speaking' && line?.who === 'coach' ? line : null
  const turn = turnOf(dialog, run.turnId)
  return (
    <div className="dlg" data-phase={phase}>
      <div className="dlgScene">
        {run.npc && <DialogMia key={run.npcKey} line={run.npc} at={run.npcAt} onEnded={run.lineDone} />}
      </div>
      <div className="dlgTop">
        <DialogLights lights={run.lights} />
        {onClose && <button type="button" className="dlgClose" onClick={onClose} aria-label="Закрыть">✕</button>}
      </div>
      <PitCall key={`${run.idx}-${coach?.text ?? ''}`} line={coach} at={run.idx} onEnded={run.lineDone} />
      <div className={`dlgPanel${listening ? ' is-up' : ''}`} aria-hidden={!listening} inert={!listening || undefined}>
        {turn && <DialogListener key={run.attempt} turn={turn} listening={listening} onHeard={run.heard} allowTyping={allowTyping} />}
        <div className="dlgActions">
          <button type="button" className="dlgBtn" onClick={run.repeat} disabled={!listening}>Ещё раз</button>
          <button type="button" className="dlgBtn dlgBtn--pit" onClick={run.help} disabled={!listening}>Пит, помоги</button>
        </div>
      </div>
    </div>
  )
}
