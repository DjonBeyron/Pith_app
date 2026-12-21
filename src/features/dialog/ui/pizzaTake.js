import { useEffect, useRef, useState } from 'react'

// «Забери пиццу» (владелец 2026-12-21): диалог закончен — коробка уезжает со стойки к ученику (DialogPizzaBox is-taking, LEAVE_MS), последний пункт списка дел Пита зачёркивается,
// и только потом сцена отдаёт итог наружу. Отсчёт — от конца диалога: пицца поехала (0) → пункт отмечен (TAKE_AT, пока коробка ещё в пути) → итог наружу (FINISH_AT: коробка скрылась,
// галочка и линия зачёркивания дорисованы — PitTask открывает окно списка само и рисует их с задержкой до ≈ 1,25 с).
export const LEAVE_MS = 700, TAKE_AT = 300, FINISH_AT = 1600

/** Стадия по времени от конца диалога: 'idle' — ещё не шло, 'leaving' — пицца едет, 'taken' — пункт отмечен, 'fin' — итог можно отдавать */
export function takeStage(elapsed) {
  if (elapsed == null || elapsed < 0) return 'idle'
  return elapsed >= FINISH_AT ? 'fin' : elapsed >= TAKE_AT ? 'taken' : 'leaving'
}

/** done — диалог закончен, hasPizza — на стойке есть коробка, onFinish() — отдать итог наружу (один раз). Нет пиццы — итог сразу.
 *  Возвращает { taking, taken } для стойки и списка дел. */
export function useTakePizza({ done, hasPizza, onFinish }) {
  const [stage, setStage] = useState('idle')
  const finish = useRef(onFinish)
  useEffect(() => { finish.current = onFinish })
  useEffect(() => {
    if (!done) return undefined
    if (!hasPizza) { finish.current?.(); return undefined }
    setStage('leaving') // eslint-disable-line react-hooks/set-state-in-effect
    const a = setTimeout(() => setStage('taken'), TAKE_AT)
    const b = setTimeout(() => finish.current?.(), FINISH_AT)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [done, hasPizza])
  return { taking: stage !== 'idle', taken: stage === 'taken' }
}
