import { useRef, useEffect, useCallback, useMemo } from 'react'
import { pLog } from '../../shared/lib/debug.js'
import { readTapMode } from '../player/modules/rotate-phone/wordLaneHudSettings.js'
import { scoreRace } from './raceSim.js'
import { memoryOn, outcomesOf } from './raceMemory.js'
import { newGameId } from '../../shared/api/gameStageApi.js'
import { stageOf, capTap, stageDelta, pushRaceStage, examOutcomes, withoutExam } from './raceStageWrite.js'

// Память слов игры «Встряхнём память»: запись после каждого этапа (raceStageWrite.js). Хук директора useRaceActs: следит за сменой этапа (running) и пишет слова закончившегося этапа;
// на итоге директор зовёт final(res) — дописывается остаток, ответ — сумма настоящих XP игры. Запросы идут строго по очереди (chain), одно слово — один раз (sent), новая игра (другое семя плана) — новый ключ.
// Память не пишут: фикстуры стенда, режим теста админа, старт с этапа (raceMemory.memoryOn).
const blank = () => ({ seed: null, id: null, sent: {}, stage: null, xp: 0, streak: null, capped: false, server: false, chain: Promise.resolve() })

export function useRaceMemoryWrite({ on, plan, running, box, exam = null }) { // exam() → { m, stages } — машина Мии и стадии: исходы экзамена (raceStageWrite.examOutcomes)
  const ref = useRef(null)
  const write = useCallback((stage, score) => {
    const st = (ref.current ??= blank())
    if (st.seed !== plan.seed) Object.assign(st, { seed: plan.seed, id: newGameId(), sent: {}, xp: 0, streak: null, capped: false, server: false })
    const ex = stage === 'boss' || stage === 'final' ? exam?.() : null
    const delta = stageDelta(st.sent, { ...capTap(withoutExam(outcomesOf(score), plan), readTapMode()), ...(ex ? examOutcomes(ex.m, ex.stages) : {}) })
    for (const [k, o] of Object.entries(delta)) st.sent[k] = o.outcome
    st.chain = st.chain.then(() => pushRaceStage({ gameId: st.id, stage, outcomes: delta, lessonId: plan.lessonId ?? null }))
      .then(r => { st.xp += r.xp; st.streak = r.streak ?? st.streak; st.capped = st.capped || r.capped; st.server = st.server || r.server })
      .catch(e => pLog(`[memory] этап «${stage}»: сбой записи (${e?.message ?? e})`))
    return st.chain.then(() => ({ xp: st.xp, streak: st.streak, capped: st.capped, server: st.server }))
  }, [plan, exam])

  const stage = on && memoryOn(plan) ? stageOf(running) : null
  useEffect(() => {
    if (!stage) return
    const st = (ref.current ??= blank())
    const prev = st.stage
    st.stage = stage
    if (prev && prev !== stage && prev !== 'final') write(prev, scoreRace(plan, box.s)) // этап закончился — его слова уходят в память сразу
  }, [stage, write, plan, box])

  /** Итог игры: res — reportRace; → Promise<{ xp, streak, capped, server }> | null (память не пишется) */
  const final = useCallback(res => (memoryOn(plan) ? write('final', res) : Promise.resolve(null)), [plan, write])
  return useMemo(() => ({ final }), [final])
}
