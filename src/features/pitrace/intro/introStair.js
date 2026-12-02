// Адаптивная лесенка мини-игры «Знакомство» (решение владельца 2026-12-02: короткая игра, около 8 слов, вместо фиксированных 16). Чистый автомат одного прохода, без React и таймеров.
// Проход начинается со ступени 2 (A2): верно — следующее слово ступенью выше, иначе (неверно / «не знаю» / не успел) — ступенью ниже. В проходе STAIR_TRIALS слов;
// три промаха подряд — проход кончается раньше («достаточно, я понял»). Так сильный человек не тратит время на лёгкие слова, а слабый не упирается в трудные.
// Ответ — выбор из PILLS пилюль (не из трёх: угадать труднее) или голос; «не знаю» — отдельный исход: он честнее ошибки и весит в оценке больше (introResult.js).
// Случайность — только от семени (rngFor): одна игра воспроизводима.
import { rngFor, rngShuffle } from '../../rehearsal/rehearsalSeed.js'
import { INTRO_STEPS, INTRO_WORDS, introWordsAt } from './introWords.js'

export const STAIR_TRIALS = 4
export const STAIR_START = 2
export const MISS_STOP = 3
export const PILLS = 4
export const RESULTS = ['ok', 'wrong', 'unknown', 'late']

const clampStep = s => Math.min(INTRO_STEPS, Math.max(1, s))

/** Начало прохода: pass 'a' | 'b' */
export const startStair = (pass, seed = 'intro') => ({ pass, seed: String(seed), step: STAIR_START, trials: [], missRun: 0, done: false, stop: null })

/** Слово текущего шага: ещё не игравшее слово ступени; кончились — ближайшая ступень (сначала ниже). Проход кончен — null */
export function stairWord(s) {
  if (s.done) return null
  const used = new Set(s.trials.map(t => t.en))
  for (const step of [s.step, s.step - 1, s.step + 1, s.step - 2, s.step + 2, s.step - 3, s.step + 3]) {
    if (step < 1 || step > INTRO_STEPS) continue
    const free = rngShuffle(rngFor(s.seed, `intro-${s.pass}-${step}`), introWordsAt(s.pass, step)).filter(x => !used.has(x.en))
    if (free.length) return free[0]
  }
  return null
}

/** Пилюли шага: верный ответ и PILLS − 1 отвлекающих — слова того же прохода, сначала той же ступени, потом соседних; порядок по семени. → [{ text, right }] (проход A — английские слова, B — переводы) */
export function stairPills(s, word = stairWord(s)) {
  if (!word) return []
  const side = x => (s.pass === 'a' ? x.en : x.ru)
  const pool = INTRO_WORDS.filter(x => x.pass === s.pass && x.en !== word.en).sort((x, y) => Math.abs(x.step - word.step) - Math.abs(y.step - word.step) || x.en.localeCompare(y.en))
  const near = pool.filter(x => Math.abs(x.step - word.step) <= 1)
  const picked = rngShuffle(rngFor(s.seed, `intro-pills-${word.en}`), near.length >= PILLS - 1 ? near : pool).slice(0, PILLS - 1)
  return rngShuffle(rngFor(s.seed, `intro-order-${word.en}`), [word, ...picked]).map(x => ({ text: side(x), right: x.en === word.en }))
}

/** Ответ на текущее слово: result — 'ok' | 'wrong' | 'unknown' | 'late', ms — время ответа (нет — null). → новое состояние */
export function stairAnswer(s, result, ms = null) {
  const word = stairWord(s)
  if (!word || !RESULTS.includes(result)) return s
  const ok = result === 'ok'
  const trials = [...s.trials, { en: word.en, ru: word.ru, step: word.step, topic: word.topic, result, ms: Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null }]
  const missRun = ok ? 0 : s.missRun + 1
  const stop = missRun >= MISS_STOP ? 'misses' : trials.length >= STAIR_TRIALS ? 'full' : null
  return { ...s, trials, missRun, step: clampStep(s.step + (ok ? 1 : -1)), done: !!stop, stop }
}

/** Потолок прохода: самая высокая ступень с верным ответом (0 — ни одного) */
export const stairCeil = s => Math.max(0, ...s.trials.filter(t => t.result === 'ok').map(t => t.step))
