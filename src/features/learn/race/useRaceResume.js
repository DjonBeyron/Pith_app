import { useState, useEffect, useMemo } from 'react'
import { loadResume, onResumeChanged, resumePlan } from './raceResume.js'

// Точка «Продолжить игру» для шапки «Моей памяти»: читается при показе, по сигналу (игру бросили / точку сняли) и при возврате в приложение (день мог смениться — точка живёт до конца дня).
// → { point, plan } — plan: готовый план продолжения или null (точки нет либо продолжать нечего)
export function useRaceResume(on = true) {
  const [point, setPoint] = useState(null)
  useEffect(() => {
    if (!on) return undefined
    let alive = true
    const load = () => loadResume().then(p => { if (alive) setPoint(p) })
    load()
    const off = onResumeChanged(load)
    document.addEventListener('visibilitychange', load)
    return () => { alive = false; off(); document.removeEventListener('visibilitychange', load) }
  }, [on])
  const plan = useMemo(() => (on && point ? resumePlan(point) : null), [on, point])
  return { point: plan ? point : null, plan }
}
