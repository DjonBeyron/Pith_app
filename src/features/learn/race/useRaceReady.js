import { useState, useEffect, useCallback } from 'react'
import { loadPlanDeps } from '../../pitrace/plan/racePlanSources.js'
import { planReadiness } from '../../pitrace/plan/racePlanReady.js'
import { pLog } from '../../../shared/lib/debug.js'

// Готовность игры «Встряхни память» для строки в «Моей памяти»: данные плана (racePlanSources.loadPlanDeps, кэш 5 минут) и решение planReadiness. on — вкладка видна (иначе не грузим);
// reload() — перечитать мимо кэша (после игры слова сдвинулись). → { deps, ready } — null, пока не загрузилось.
// Слова без озвучки перевода в игру не идут — их число уходит в журнал («[plan] …»), чтобы админ видел, почему игра не собирается.
export function useRaceReady(on) {
  const [deps, setDeps] = useState(null)
  const [rev, setRev] = useState(0)
  useEffect(() => {
    if (!on) return undefined
    let alive = true
    loadPlanDeps({ force: rev > 0 }).then(d => {
      if (!alive) return
      const r = planReadiness(d)
      if (r.unvoiced > 0) pLog(`[plan] слов без озвучки (слово или перевод) — в игру не идут: ${r.unvoiced}; годных слов ${r.have}${r.ok ? '' : `, до игры не хватает ${r.need}`}`)
      setDeps(d)
    })
    return () => { alive = false }
  }, [on, rev])
  const reload = useCallback(() => setRev(n => n + 1), [])
  return { deps, ready: deps ? planReadiness(deps) : null, reload }
}
