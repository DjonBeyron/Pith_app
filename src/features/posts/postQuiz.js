// Мини-игра поста «Выбери перевод» — чистая логика, без React, таймеров и сети. Для постов, где играющих слов меньше, чем нужно
// настоящей «Встряхни память» (postCheck.gameOf → 'quiz'). По очереди: фраза звучит и показывается → OPTIONS вариантов перевода → итог.
// Варианты — переводы других фраз этого же поста (сначала играющих, потом остальных); порядок и выбор — от семени: одна игра воспроизводима.
export const OPTIONS = 3

function rng(seed) { // mulberry32 по хэшу строки
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  let s = h >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function shuffle(list, rnd) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const norm = s => String(s ?? '').trim().toLowerCase()

/**
 * Раунды игры: [{ id, en, ru, key, options: [{ text, right }] }].
 * items — играющие фразы (postCheck.playItems); pool — переводы всех фраз поста (запас неверных вариантов).
 */
export function buildQuiz(items, pool = [], seed = 'post') {
  const rnd = rng(seed)
  const all = [...new Map([...items.map(i => i.ru), ...pool].filter(Boolean).map(t => [norm(t), t])).values()]
  return shuffle(items, rnd).map(it => {
    const wrong = shuffle(all.filter(t => norm(t) !== norm(it.ru)), rnd).slice(0, OPTIONS - 1)
    return { id: it.id, en: it.en, ru: it.ru, key: it.key, options: shuffle([{ text: it.ru, right: true }, ...wrong.map(text => ({ text, right: false }))], rnd) }
  })
}

/** Начало: { rounds, at, picked (номер выбранного варианта | null), ok, done } */
export const startQuiz = rounds => ({ rounds, at: 0, picked: null, ok: 0, done: rounds.length === 0 })

/** Ответ на текущий раунд (второй ответ на тот же раунд не считается) */
export function pickOption(s, index) {
  const round = s.rounds[s.at]
  if (s.done || s.picked != null || !round?.options[index]) return s
  return { ...s, picked: index, ok: s.ok + (round.options[index].right ? 1 : 0) }
}

/** К следующему раунду (только после ответа); после последнего — итог */
export function nextRound(s) {
  if (s.done || s.picked == null) return s
  const at = s.at + 1
  return at >= s.rounds.length ? { ...s, picked: null, done: true } : { ...s, at, picked: null }
}

/** Итог: { ok, total, tone: 'all' | 'some' | 'few' } */
export function quizResult(s) {
  const total = s.rounds.length
  return { ok: s.ok, total, tone: s.ok === total ? 'all' : s.ok * 2 >= total ? 'some' : 'few' }
}
