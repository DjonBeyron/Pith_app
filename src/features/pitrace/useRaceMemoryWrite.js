import { useRef, useEffect, useCallback, useMemo } from 'react'
import { pLog } from '../../shared/lib/debug.js'
import { readTapMode } from '../player/modules/rotate-phone/wordLaneHudSettings.js'
import { scoreRace } from './raceSim.js'
import { memoryOn, outcomesOf } from './raceMemory.js'
import { newGameId } from '../../shared/api/gameStageApi.js'
import { stageOf, capTap, stageDelta, pushRaceStage, examOutcomes, withoutExam } from './raceStageWrite.js'
import { LEAVE_MIN, leaveShare, playedOnly, examPlayed, emitRaceLeave } from './raceLeave.js'
import { queueGameStage } from '../../shared/api/gameStageQueue.js'

// Память слов игры «Встряхнём память»: запись после каждого этапа (raceStageWrite.js). Хук директора useRaceActs: следит за сменой этапа (running) и пишет слова закончившегося этапа;
// на итоге директор зовёт final(res) — дописывается остаток, ответ — сумма настоящих XP игры. Запросы идут строго по очереди (chain), одно слово — один раз (sent), новая игра (другое семя плана) — новый ключ.
// Память не пишут: фикстуры стенда, режим теста админа, старт с этапа (raceMemory.memoryOn).
// Выход посреди игры (размонтирование до итога, решение владельца 2026-12-28): пройдено ≥ 30 % шагов (raceLeave.leaveShare) — отыгранные слова недоигранного этапа пишутся сразу, тем же путём, и уходит сигнал
// «игру бросили» (raceLeave.emitRaceLeave → «Продолжить игру» в «Моей памяти»); меньше — ничего. «Продолжить игру»: plan.resume.sent — слова, записанные до выхода, повторно не пишутся.
// Без сети этап уходит в локальную очередь (shared/api/gameStageQueue.js) и досылается при входе во вкладку; сервер повтор по ключу игры не пишет.
const blank = () => ({ seed: null, id: null, sent: {}, stage: null, xp: 0, streak: null, capped: false, server: false, chain: Promise.resolve() })

export function useRaceMemoryWrite({ on, plan, running, box, exam = null }) { // exam() → { m, stages } — машина Мии и стадии: исходы экзамена (raceStageWrite.examOutcomes)
  const ref = useRef(null)
  const write = useCallback((stage, score, leave = false) => { // leave — выход посреди этапа: экзамен отдаёт только отвеченные слова
    const st = (ref.current ??= blank())
    if (st.seed !== plan.seed) Object.assign(st, { seed: plan.seed, id: newGameId(), sent: { ...plan.resume?.sent }, xp: 0, streak: null, capped: false, server: false })
    const ex = stage === 'boss' || stage === 'final' ? exam?.() : null
    const delta = stageDelta(st.sent, { ...capTap(withoutExam(outcomesOf(score), plan), readTapMode()), ...(ex ? (leave ? examPlayed : examOutcomes)(ex.m, ex.stages) : {}) })
    for (const [k, o] of Object.entries(delta)) st.sent[k] = o.outcome
    st.chain = st.chain.then(() => pushRaceStage({ gameId: st.id, stage, outcomes: delta, lessonId: plan.lessonId ?? null, queue: queueGameStage }))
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

  const live = useRef(null) // свежие данные для выхода: размонтирование читает их, а не замыкание первого рендера
  useEffect(() => { live.current = { plan, write, box, exam, cur: running ?? live.current?.cur ?? null } }, [plan, write, box, exam, running]) // на паузе running = null — помним последнюю стадию
  useEffect(() => () => {
    const st = ref.current, lv = live.current
    if (!lv || !st?.stage || st.stage === 'final' || !memoryOn(lv.plan)) return
    const ex = lv.exam?.(), share = leaveShare(ex?.stages, lv.cur, lv.box.s, ex?.m)
    if (share < LEAVE_MIN) { pLog(`[memory] выход из игры на ${Math.round(share * 100)} % — меньше ${LEAVE_MIN * 100} %, этап «${st.stage}» в память не пишется`); return }
    pLog(`[memory] выход из игры на ${Math.round(share * 100)} % — отыгранные слова этапа «${st.stage}» пишутся сейчас`)
    lv.write(st.stage, scoreRace(lv.plan, playedOnly(lv.box.s)), true).then(() => emitRaceLeave({ plan: lv.plan, stage: st.stage, share, sent: { ...st.sent } }))
  }, [])

  /** Итог игры: res — reportRace; → Promise<{ xp, streak, capped, server }> | null (память не пишется) */
  const final = useCallback(res => (memoryOn(plan) ? write('final', res) : Promise.resolve(null)), [plan, write])
  return useMemo(() => ({ final }), [final])
}
