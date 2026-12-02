// Прод-план игры «Встряхнём память» (PLAN_RACE_INTEGRATION_FABLE.md, этап 1 «чистовик плана»): из данных памяти — готовый план для запуска из «Моей памяти», без фикстур и чужих слов.
// buildGamePlan(deps, { test, run, vacation }) → { ok, reason, need, plan }: готовность (racePlanReady) → опорная фраза (racePlanBase) → buildMemoryPlan с флагом starter (добор только стартовым набором)
// и режимом STAGES_ROUND («Конвейер слов» A и B → «Скажи» → Мия → итог; «Вершины» и «Спуска» в проде нет). test — режим теста админа: порог слов не мешает, память не пишется (memoryWrite: false).
// plan.exam — слова экзамена Мии (boss/examWords.js): отложены из памяти до сборки, поэтому в «Конвейере слов» их нет; пусто — экзамена нет; plan.examLeft — сколько усвоенных слов «пора» не хватает до экзамена (счётчик итога).
// run — номер игры за день (семя: вторая игра дня не повторяет первую слово в слово). Чистая функция.
import { memoryPlan } from '../../rehearsal/rehearsalPlan.js'
import { STAGES_ROUND } from '../raceOnly.js'
import { planReadiness } from './racePlanReady.js'
import { pickBasePhrase, basePlanOf } from './racePlanBase.js'
import { examWords, examCountdown } from '../boss/examWords.js'
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'

export function buildGamePlan(deps0 = {}, { test = false, run = 0, vacation = false } = {}) {
  const ready = planReadiness(deps0, { vacation })
  if (!ready.ok && !test) return { ...ready, plan: null }
  const exam = examWords(deps0) // экзамен Мии: усвоенные слова, которым пора, — до финала в игре не летят
  const held = new Set(exam.map(w => w.text))
  const deps = held.size ? { ...deps0, held, memory: deps0.memory.filter(r => !held.has(wordKey(r?.word))) } : deps0
  const mod = pickBasePhrase(deps)
  const base = mod && basePlanOf(mod, deps)
  if (!base) return { ...ready, ok: false, reason: 'no_phrase', plan: null }
  const seed = `${deps.today ?? ''}|${base.moduleId}|${run}`
  const plan = memoryPlan({ ...base, seed, game: 'race', round: STAGES_ROUND, starter: true, exam, examLeft: exam.length ? 0 : examCountdown(deps0).need, ...(test ? { memoryWrite: false } : {}) }, { ...deps, currentId: base.moduleId })
  return plan ? { ...ready, ok: true, reason: null, plan } : { ...ready, ok: false, reason: 'no_phrase', plan: null }
}
