import { useState, useCallback, useEffect, useRef } from 'react'
import { initialRun, runPhase, advance, onHeard, onHelp, onRepeat, onIdle } from './dialogRun.js'
import { lightsInfo } from '../engine/dialogHints.js'
import { summarize, HEARD_MAX } from '../engine/dialogDirector.js'
import { starsInfo } from '../engine/dialogStars.js'
import { track } from '../../../shared/lib/analytics/track.js'
import { PIT_DIALOG_START, PIT_DIALOG_TURN, PIT_DIALOG_DONE } from '../../../shared/lib/analytics/eventNames.js'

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
  const hint = useCallback(() => setR(cur => onIdle(cur, dialog)), [dialog])
  const phase = runPhase(r)
  // Аналитика финала (v3.3.428): старт, каждый ход ученика и итог. Считается по журналу разговора — редьюсер остаётся чистым
  const sent = useRef({ n: 0, start: false, done: false })
  useEffect(() => {
    const st = sent.current, id = dialog?.id ?? null
    if (!st.start) { st.start = true; track(PIT_DIALOG_START, { dialog: id }) }
    for (const l of r.log.slice(st.n)) {
      if (l.who === 'you') track(PIT_DIALOG_TURN, { dialog: id, turn: l.turn, kind: l.kind, intent: l.intent ?? null, ...(l.kind === 'none' ? { heard: String(l.text ?? '').slice(0, HEARD_MAX) } : {}) })
    }
    st.n = r.log.length
    if (phase === 'done' && !st.done) {
      st.done = true
      const sum = summarize(r.game), help = role => sum.targetHits.find(h => h.role === role)?.help ?? null
      track(PIT_DIALOG_DONE, { dialog: id, lights: sum.lights.used, target_help: help('target'), transfer_help: help('transfer'), soft: sum.soft.length, forced: sum.assisted.filter(a => a.forced).length })
    }
  }, [r, phase, dialog])
  return {
    phase, line: r.queue[r.idx] ?? null, idx: r.idx, npc: r.npc, npcKey: r.npcKey, npcAt: r.npcAt, turnId: r.game.turnId, attempt,
    nudged: !!r.game.nudged?.[r.game.turnId], model: !!r.game.model?.[r.game.turnId], said: r.game.said ?? null, got: r.game.got ?? null, lights: lightsInfo(r.game), stars: starsInfo(r.game, dialog), log: r.log, summary: phase === 'done' ? summarize(r.game, dialog) : null,
    lineDone, heard, help, repeat, hint,
  }
}
