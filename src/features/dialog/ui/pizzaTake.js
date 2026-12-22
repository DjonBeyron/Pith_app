import { useCallback, useEffect, useRef, useState } from 'react'

// «Забери пиццу» (владелец 2026-12-21): диалог закончен — коробка на стойке пульсирует и ждёт ТАПА (ASK_MAX_MS; не тронули — уезжает сама). Тап нужен не только как действие:
// это касание, в котором закрывается микрофон и заново создаются звуки интерфейса для чата (chatAudioBack.js) — без касания iPhone звуки чата после кафе не играет.
// Дальше, как раньше: коробка уезжает к ученику (DialogPizzaBox is-taking, LEAVE_MS), последний пункт списка дел Пита зачёркивается, и только потом сцена отдаёт итог наружу.
// Отсчёт — от взятия: пицца поехала (0) → пункт отмечен (TAKE_AT, пока коробка ещё в пути) → итог наружу (FINISH_AT: коробка скрылась, галочка и зачёркивание дорисованы).
// FINISH_AT 1600 → 3800 (владелец 2026-12-22: «не успел прочитать выполненные задания в списке дел — пусть кафе повисит в конце дольше»): после галочки список висит ещё ≈ 2,5 с.
export const LEAVE_MS = 700, TAKE_AT = 300, FINISH_AT = 3800, ASK_MAX_MS = 7000

/** Стадия по времени от взятия пиццы: 'idle' — ещё не шло, 'leaving' — пицца едет, 'taken' — пункт отмечен, 'fin' — итог можно отдавать */
export function takeStage(elapsed) {
  if (elapsed == null || elapsed < 0) return 'idle'
  return elapsed >= FINISH_AT ? 'fin' : elapsed >= TAKE_AT ? 'taken' : 'leaving'
}

/** done — диалог закончен, hasPizza — на стойке есть коробка, onTake(byTap) — пиццу взяли (в касании, если byTap), onFinish() — отдать итог наружу (один раз).
 *  Нет пиццы — итог сразу. Возвращает { asking, taking, taken, take } для стойки и списка дел; take — обработчик тапа по коробке. */
export function useTakePizza({ done, hasPizza, onFinish, onTake = null }) {
  const [stage, setStage] = useState('idle')
  const live = useRef({ onFinish, onTake }), at = useRef('idle'), timers = useRef([])
  useEffect(() => { live.current = { onFinish, onTake } })
  const go = useCallback(byTap => {
    if (at.current !== 'ask') return
    at.current = 'leaving'
    timers.current.forEach(clearTimeout)
    try { live.current.onTake?.(byTap) } catch { /* звук не мешает финалу сцены */ }
    setStage('leaving')
    timers.current = [setTimeout(() => setStage('taken'), TAKE_AT), setTimeout(() => live.current.onFinish?.(), FINISH_AT)]
  }, [])
  useEffect(() => {
    if (!done) return undefined
    if (!hasPizza) { try { live.current.onTake?.(false) } catch { /* звук не мешает */ } live.current.onFinish?.(); return undefined }
    at.current = 'ask'
    setStage('ask') // eslint-disable-line react-hooks/set-state-in-effect
    timers.current = [setTimeout(() => go(false), ASK_MAX_MS)]
    return () => timers.current.forEach(clearTimeout)
  }, [done, hasPizza, go])
  const take = useCallback(() => go(true), [go])
  return { asking: stage === 'ask', taking: stage === 'leaving' || stage === 'taken', taken: stage === 'taken', take }
}
