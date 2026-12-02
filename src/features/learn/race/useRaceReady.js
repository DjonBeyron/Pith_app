import { useState, useEffect, useCallback } from 'react'
import { loadPlanDeps } from '../../pitrace/plan/racePlanSources.js'
import { planReadiness } from '../../pitrace/plan/racePlanReady.js'

// Готовность игры «Встряхнём память» для кнопки в «Моей памяти»: данные плана (racePlanSources.loadPlanDeps, кэш 5 минут) и решение planReadiness. on — вкладка видна (иначе не грузим);
// reload() — перечитать мимо кэша (после игры слова сдвинулись). → { deps, ready } — null, пока не загрузилось.
export function useRaceReady(on) {
  const [deps, setDeps] = useState(null)
  const [rev, setRev] = useState(0)
  useEffect(() => {
    if (!on) return undefined
    let alive = true
    loadPlanDeps({ force: rev > 0 }).then(d => { if (alive) setDeps(d) })
    return () => { alive = false }
  }, [on, rev])
  const reload = useCallback(() => setRev(n => n + 1), [])
  return { deps, ready: deps ? planReadiness(deps) : null, reload }
}
