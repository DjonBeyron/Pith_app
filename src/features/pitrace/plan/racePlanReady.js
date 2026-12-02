// Готовность игры «Встряхнём память» к запуску из «Моей памяти» (PLAN_RACE_INTEGRATION_FABLE.md, раздел 3 «Пороги»): хватает ли своих слов и почему нет. Чистые функции без сети; deps — racePlanSources.loadPlanDeps.
// Слово ГОДИТСЯ в игру, если оно в памяти (ступень ≥ 1), не служебное (rehearsalStopWords.js — такие в «Конвейер слов» не едут), у него есть перевод (curricula.word_translations) и озвучка:
// английское слово (word_audio по wordKey) и его перевод голосом Пита (word_audio по ключу `ru:перевод`, как raceTrans.transKey). Библиотека не загружена — про озвучку судить нельзя (reason 'offline').
import { wordKey, cleanWordText } from '../../../shared/lib/wordAudio/wordKey.js'
import { levelOfWord } from '../../../shared/lib/memory/memoryLevels.js'
import { isStopWord } from '../../rehearsal/rehearsalStopWords.js'
import { allTranslations } from './racePhraseOf.js'

export const READY_MIN = 6 // меньше годных слов — кнопки «Сыграть» нет, вместо неё «нужно ещё N» (= raceWords.SPRINT_MIN)

/** Ключ озвучки перевода в word_audio — тот же, что raceTrans.transKey (свой экземпляр: raceTrans тянет движок игры, а план от него не зависит; равенство держит тест) */
export const ruKey = text => { const t = cleanWordText(text).toLowerCase(); return t ? `ru:${t}` : null }

/** Озвучены ли слово и его перевод; lib — Map библиотеки word_audio; не Map (не загружена) — true: не знаем, не отсеиваем */
export function voicedWord(text, translation, lib) {
  if (!(lib instanceof Map)) return true
  return !!lib.get(wordKey(text))?.url && !!lib.get(ruKey(translation))?.url
}

/** Слова памяти, годные в игру: [{ text, translation, level, due, lapses, at }] (at — last_reviewed_at); unvoiced — сколько отсеяно только из-за озвучки */
export function playableWords(deps = {}) {
  const tr = allTranslations(deps.curricula)
  const today = deps.today || ''
  const seen = new Set()
  const words = []
  let unvoiced = 0
  for (const row of Array.isArray(deps.memory) ? deps.memory : []) {
    const k = wordKey(row?.word)
    if (!k || seen.has(k) || levelOfWord(row) < 1 || isStopWord(k) || !tr.get(k)) continue
    seen.add(k)
    if (!voicedWord(k, tr.get(k), deps.wordAudio)) { unvoiced++; continue }
    words.push({ text: k, translation: tr.get(k), level: levelOfWord(row), due: !!row.due_on && row.due_on <= today, lapses: Math.max(0, Math.floor(Number(row.lapses) || 0)), at: row.last_reviewed_at ?? null })
  }
  return { words, unvoiced }
}

const BLOCKING = ['memory', 'curricula', 'wordAudio'] // без этих источников план честно не собрать

/**
 * Можно ли играть: { ok, reason, need, have, due, unvoiced }.
 * reason: null — можно; 'vacation' — отпуск (кнопка скрыта); 'offline' — данные не загрузились; 'empty' — память пуста; 'few' — годных слов меньше READY_MIN (need — сколько ещё нужно).
 */
export function planReadiness(deps = {}, { vacation = false } = {}) {
  const none = { ok: false, need: 0, have: 0, due: 0, unvoiced: 0 }
  if (vacation) return { ...none, reason: 'vacation' }
  const failed = (Array.isArray(deps.errors) ? deps.errors : []).some(e => BLOCKING.includes(String(e).split(':')[0]))
  if (failed || !(deps.wordAudio instanceof Map)) return { ...none, reason: 'offline' }
  if (!Array.isArray(deps.memory) || !deps.memory.length) return { ...none, reason: 'empty', need: READY_MIN }
  const { words, unvoiced } = playableWords(deps)
  const stat = { have: words.length, due: words.filter(w => w.due).length, unvoiced }
  if (words.length < READY_MIN) return { ok: false, reason: 'few', need: READY_MIN - words.length, ...stat }
  return { ok: true, reason: null, need: 0, ...stat }
}
