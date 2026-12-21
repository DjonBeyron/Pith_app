import { useEffect, useRef } from 'react'

// Ученик молчит и не трогает микрофон (журнал владельца v3.3.443: 160 секунд тишины — подсказки не было, она ждала попытки): через несколько секунд ожидания экран сам зовёт
// подсказку. steps — [[мс от начала ожидания, функция]]; идёт запись или ученик печатает (busyRef) — шаг ОТКЛАДЫВАЕТСЯ: проверяется снова каждые RETRY_MS и срабатывает, когда запись кончилась без ответа
// (владелец 2026-12-18: «подсказки не должны появляться, если пользователь начал говорить»; раньше шаг в таком случае пропадал совсем). Отсчёт начинается заново на каждое ожидание ответа (key).
export const IDLE_MS = Math.round(3600 * 1.15) // 4140 мс: 2026-12-21 владелец — «подсказки хода на 15 % позже» (было 3600). 2026-12-19 (после правки v3.3.554 подсказка перестала ждать конца автозаписи и стала приходить слишком рано): «в два раза дольше» — 1,8 → 3,6 с. Раньше: было 5 с → 3 с (владелец 2026-12-18: «на 40 % раньше») → 1,8 с (2026-12-19: «всё равно долго жду, ещё на 40 %»)
export const FIRST_K = 1.35 // самый первый ход сцены (приветствие): подсказка намеренно на 35 % позже (владелец 2026-12-19) — ученик только вошёл в кафе и осматривается
export const idleMs = first => Math.round(IDLE_MS * (first ? FIRST_K : 1))
export const RETRY_MS = 1000

export function useIdleHint({ listening, key, steps, busyRef }) {
  const stepsRef = useRef(steps)
  useEffect(() => { stepsRef.current = steps })
  const count = steps.length
  useEffect(() => {
    if (!listening) return undefined
    const timers = []
    const arm = (i, ms) => { timers[i] = setTimeout(() => { if (busyRef.current) arm(i, RETRY_MS); else stepsRef.current[i]?.[1]?.() }, ms) }
    for (let i = 0; i < count; i++) arm(i, stepsRef.current[i][0])
    return () => timers.forEach(clearTimeout)
  }, [listening, key, count, busyRef])
}
