// Прод-план игры «Встряхни память» (PLAN_RACE_INTEGRATION_FABLE.md, этап 1 «чистовик плана»): из данных памяти — готовый план для запуска из «Моей памяти», без фикстур и чужих слов.
// buildGamePlan(deps, { test, run, vacation }) → { ok, reason, need, plan }: готовность (racePlanReady) → опорная фраза (racePlanBase) → buildMemoryPlan с флагом starter (добор только стартовым набором)
// и режимом STAGES_ROUND («Конвейер слов» A и B → «Скажи» → Мия → итог; «Вершины» и «Спуска» в проде нет). test — режим теста админа: порог слов не мешает, память не пишется (memoryWrite: false).
// run — номер игры за день (семя: вторая игра дня не повторяет первую слово в слово). Чистая функция.
import { memoryPlan } from '../../rehearsal/rehearsalPlan.js'
import { STAGES_ROUND } from '../raceOnly.js'
import { planReadiness } from './racePlanReady.js'
import { pickBasePhrase, basePlanOf } from './racePlanBase.js'

export function buildGamePlan(deps = {}, { test = false, run = 0, vacation = false } = {}) {
  const ready = planReadiness(deps, { vacation })
  if (!ready.ok && !test) return { ...ready, plan: null }
  const mod = pickBasePhrase(deps)
  const base = mod && basePlanOf(mod, deps)
  if (!base) return { ...ready, ok: false, reason: 'no_phrase', plan: null }
  const seed = `${deps.today ?? ''}|${base.moduleId}|${run}`
  const plan = memoryPlan({ ...base, seed, game: 'race', round: STAGES_ROUND, starter: true, ...(test ? { memoryWrite: false } : {}) }, { ...deps, currentId: base.moduleId })
  return plan ? { ...ready, ok: true, reason: null, plan } : { ...ready, ok: false, reason: 'no_phrase', plan: null }
}
