// Слова ЭКЗАМЕНА Мии («Шкала памяти», решение владельца 2026-12-02 — PROJECT.md): «Усвоенные» слова (ступень 3: шаг 5, ещё не в постоянной памяти), которым пора повторяться.
// До финала они в игре не летят: прод-план (plan/racePlanGame.js) сначала откладывает их сюда, а «Конвейер слов» собирает из остальных. Меньше EXAM_MIN таких слов — экзамена нет (и слова летят как обычные).
// Порядок: дольше всех не повторявшиеся первыми. Чистые функции; deps — racePlanSources.loadPlanDeps.
import { playableWords } from '../plan/racePlanReady.js'

export const EXAM_LEVEL = 3 // «Усвоенные» (memoryLevels.js)
export const EXAM_MIN = 3
export const EXAM_MAX = 6

const learned = deps => playableWords(deps).words.filter(w => w.level === EXAM_LEVEL)

/** Слова экзамена: [{ text, translation, level, due, lapses }] (3…6) или [] */
export function examWords(deps = {}) {
  const ready = learned(deps).filter(w => w.due).sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')) || a.text.localeCompare(b.text))
  if (ready.length < EXAM_MIN) return []
  return ready.slice(0, EXAM_MAX).map(w => ({ text: w.text, translation: w.translation, level: w.level, due: true, lapses: w.lapses }))
}

/** Счётчик «до экзамена» для итога игры: { learned — усвоенных слов всего, ready — из них пора, min — сколько нужно, need — сколько ещё не хватает } */
export function examCountdown(deps = {}) {
  const all = learned(deps)
  const ready = all.filter(w => w.due).length
  return { learned: all.length, ready, min: EXAM_MIN, need: Math.max(0, EXAM_MIN - ready) }
}
