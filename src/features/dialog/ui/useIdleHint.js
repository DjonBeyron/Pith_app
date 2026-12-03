import { useEffect, useRef } from 'react'

// Ученик молчит и не трогает микрофон (журнал владельца v3.3.443: 160 секунд тишины — подсказки не было, она ждала попытки): через несколько секунд ожидания экран сам зовёт
// подсказку. steps — [[мс от начала ожидания, функция]]; идёт запись (busyRef) — шаг пропускается. Отсчёт начинается заново на каждое ожидание ответа (key).
export const IDLE_MS = 5000

export function useIdleHint({ listening, key, steps, busyRef }) {
  const stepsRef = useRef(steps)
  useEffect(() => { stepsRef.current = steps })
  const count = steps.length
  useEffect(() => {
    if (!listening) return undefined
    const timers = Array.from({ length: count }, (_, i) => setTimeout(() => { if (!busyRef.current) stepsRef.current[i]?.[1]?.() }, stepsRef.current[i][0]))
    return () => timers.forEach(clearTimeout)
  }, [listening, key, count, busyRef])
}
