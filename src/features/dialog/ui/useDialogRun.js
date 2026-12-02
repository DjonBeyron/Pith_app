import { useState, useCallback } from 'react'
import { initialRun, runPhase, advance, onHeard, onHelp, onRepeat } from './dialogRun.js'
import { lightsInfo } from '../engine/dialogHints.js'
import { summarize } from '../engine/dialogDirector.js'

// React-обёртка над dialogRun.js: состояние прохождения диалога. dialog — JSON формата pit-dialog (engine/dialogModel.js).
// attempt растёт после каждого ответа: по нему экран пересоздаёт слушатель микрофона (новая попытка = чистый хук — тишина три раза
// не «исчерпывает» микрофон, как в «Сказать фразу»).
export function useDialogRun(dialog, { seed = 0 } = {}) {
  const [r, setR] = useState(() => initialRun(dialog, { seed }))
  const [attempt, setAttempt] = useState(0)
  const lineDone = useCallback(at => setR(cur => advance(cur, at)), [])
  const heard = useCallback(text => { setR(cur => onHeard(cur, dialog, text)); setAttempt(n => n + 1) }, [dialog])
  const help = useCallback(() => setR(cur => onHelp(cur, dialog)), [dialog])
  const repeat = useCallback(() => setR(cur => onRepeat(cur, dialog)), [dialog])
  const phase = runPhase(r)
  return {
    phase, line: r.queue[r.idx] ?? null, idx: r.idx, npc: r.npc, npcKey: r.npcKey, npcAt: r.npcAt, turnId: r.game.turnId, attempt,
    lights: lightsInfo(r.game), log: r.log, summary: phase === 'done' ? summarize(r.game) : null,
    lineDone, heard, help, repeat,
  }
}
