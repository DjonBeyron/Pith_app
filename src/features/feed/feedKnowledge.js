import { wordKey } from '../../shared/lib/wordAudio/wordKey.js'
import { KNOW_STEP } from '../learn/learnView.js'
import { levelOfStep } from '../../shared/lib/memory/memoryLevels.js'
import { seeded } from '../../shared/lib/ranking/seeded.js'
import { effectiveDifficulty } from '../../shared/lib/level/effectiveDifficulty.js'
import { DIFF_TO_LEVEL } from '../../shared/lib/level/levelRules.js'

// Лента и память слов (этап 6 системы повторения, PROJECT.md → «Лента»):
// что во фразе знакомо, подсветка слов и порядок рекомендаций. Чистые функции:
// stepOf — Map слово → шаг памяти, lessonWord — Map урок → слово (learnView).

// Слова фразы — уроки-слова модуля (между Стартом и Финалом), без повторов
export function moduleWords(lessonIds, lessonWord) {
  const ids = Array.isArray(lessonIds) && lessonIds.length > 2 ? lessonIds.slice(1, -1) : []
  return [...new Set(ids.map(id => lessonWord?.get(id)).filter(Boolean))]
}

// { total, known (шаг ≥ 3 — уровни 2–4), newWords (не в памяти — «временные», уровень 0), shaky (в памяти, шаг < 3 — уровень 1) }
export function phraseInfo(words, stepOf) {
  const inMem = words.filter(w => stepOf.has(w))
  return {
    total: words.length,
    known: inMem.filter(w => stepOf.get(w) >= KNOW_STEP).length,
    newWords: words.filter(w => !stepOf.has(w)),
    shaky: inMem.filter(w => stepOf.get(w) < KNOW_STEP),
  }
}

// Шаг памяти слова фразы или null
export const tokenStep = (text, stepOf) => stepOf?.get(wordKey(text)) ?? null

// Уровень слова фразы по стандарту (memoryLevels.js): 1 зелёный, 2 синий, 3 фиолетовый, 4 — постоянная память
// (золотистый); слова нет в памяти (уровень 0) — null: в ленте остаётся белым, серым не красим (вопрос к владельцу)
export function tokenLevel(text, stepOf, settledOf = null) {
  const key = wordKey(text)
  const step = key ? stepOf?.get(key) : null
  if (!step) return null
  return levelOfStep(step, !!settledOf?.has(key))
}

// Какую карту памяти держать для порядка ленты: первую пришедшую берём сразу, дальнейшие — только
// пока лента скрыта (иначе круг пересобирается под пальцем и слайд пересоздаётся)
export const latchRank = (held, fresh, visible) => (held == null || !visible ? fresh : held)

// Детерминированный генератор (shared/lib/ranking/seeded.js — общий с взвешенным движком):
// порядок ленты не прыгает в течение дня
export const daySeed = today => [...today].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

// Порядок рекомендаций по карте памяти (без ML):
//   0 — есть шатающееся слово (уровень 1, шаг < 3); 1–2 временных слова (уровень 0, ещё нет в памяти) при остальных
//       знакомых и выше — вверх
//   1 — прочее
//   2 — фраза без слов-уроков
//   3 — все слова временные (нет в памяти) — вниз, среди них проще — раньше (голоса сложности)
//   +1 — быстро пролистанная фраза или похожая на неё (общее слово)
// Среди равных — порядок админа. Каждая 6-я позиция — случайная фраза из
// хвоста (чтобы лента не замыкалась на знакомом). Холодный старт (память
// пуста) — порядок админа как есть.
// level — уровень слушателя после игры-знакомства (feedLevelFit.fitLevel; null — у всех остальных, порядок прежний). С ним внутри
// каждой ступени памяти раньше идёт фраза, чья сложность «на слух» ближе к уровню ear (вместо «проще — раньше» у временных слов),
// а холодный старт — весь по близости к уровню. Сложность не задана — считается «легко».
export function rankFeed(modules, { stepOf, lessonWord, skipped = new Set(), seed = 1, level = null } = {}) {
  const ear = level?.ear?.level ?? null
  if ((!stepOf?.size && ear == null) || modules.length < 2) return modules
  const cold = !stepOf?.size
  const far = d => +Math.abs((DIFF_TO_LEVEL[d] ?? DIFF_TO_LEVEL[1]) - ear).toFixed(3)
  const skippedWords = new Set(modules.filter(m => skipped.has(m.id)).flatMap(m => moduleWords(m.lessonIds, lessonWord)))
  const scored = modules.map((m, i) => {
    const words = moduleWords(m.lessonIds, lessonWord)
    const info = cold ? { newWords: [], shaky: [] } : phraseInfo(words, stepOf)
    let tier = 1
    if (cold) tier = 0
    else if (!words.length) tier = 2
    else if (info.newWords.length === words.length) tier = 3
    else if (info.shaky.length || info.newWords.length <= 2) tier = 0
    if (skipped.has(m.id) || words.some(w => skippedWords.has(w))) tier += 1
    // Сложность — голоса от порога либо сложность админа (effectiveDifficulty); иначе сырая медиана curricula.difficulty; нет — «легко»
    return { m, i, tier, diff: effectiveDifficulty(m) ?? (Number(m.difficulty) || 1) }
  })
  scored.sort((a, b) => a.tier - b.tier || (ear != null ? far(a.diff) - far(b.diff) : a.tier >= 3 ? a.diff - b.diff : 0) || a.i - b.i)
  const out = scored.map(s => s.m)
  const rand = seeded(seed)
  for (let pos = 5; pos < out.length - 1; pos += 6) {
    const j = pos + 1 + Math.floor(rand() * (out.length - pos - 1))
    ;[out[pos], out[j]] = [out[j], out[pos]]
  }
  return out
}
