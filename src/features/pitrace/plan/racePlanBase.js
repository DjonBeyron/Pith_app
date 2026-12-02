// Опорная фраза игры «Встряхнём память» (PLAN_RACE_INTEGRATION_FABLE.md, раздел 3; правило предложено, ждёт ответа владельца — Q6): игра строится вокруг одной фразы-модуля.
// pickBasePhrase(deps): среди СВОИХ опубликованных модулей (начат, закреплён или его слово в памяти) — тот, где больше всего слов «пора повторить»; при равенстве — со слабой ступенью (минимум ступеней её слов в памяти);
// ничего не просрочено — «последняя начатая». Времени начала модуля в данных нет (user_module_progress читается без даты), поэтому «последняя» = модуль, чьё слово повторяли позже всех, затем более новый модуль.
// basePlanOf(mod, deps) — сырой план урока из модуля (вход buildMemoryPlan): одна фраза-кусок, слова — слова модуля из памяти, годные в игру (racePlanReady.playableWords), плюс до двух «временных» (урок не пройден: ступень 0, в память не пишутся). Чистые функции.
import { phraseOfModule } from './racePhraseOf.js'
import { planContext } from './racePhrasePool.js'
import { playableWords, voicedWord } from './racePlanReady.js'
import { isStopWord } from '../../rehearsal/rehearsalStopWords.js'

export const MAX_TEMP_WORDS = 2 // «временных» слов опорной фразы (урок ещё не пройден) в игре не больше: серые, в память не пишутся
const MAX_BASE_WORDS = 8 // = rehearsalPlan.MAX_PLAN_WORDS: больше слов план урока не несёт

function candidates(deps) {
  const ctx = planContext(deps)
  const play = new Map(playableWords(deps).words.map(w => [w.text, w]))
  return (Array.isArray(deps.curricula) ? deps.curricula : []).filter(m => m?.published).map(mod => {
    const phrase = phraseOfModule(mod, { ...ctx, own: true })
    if (!phrase) return null
    const own = ctx.started.has(phrase.id) || ctx.pinned.has(phrase.id) || phrase.words.some(w => ctx.memByWord.has(w.text))
    if (!own) return null
    const words = phrase.words.map(w => play.get(w.text)).filter(Boolean)
    const temp = phrase.words.filter(w => !ctx.memByWord.has(w.text) && !ctx.held.has(w.text) && w.translation && !isStopWord(w.text) && voicedWord(w.text, w.translation, deps.wordAudio)).slice(0, MAX_TEMP_WORDS)
    return { mod, phrase, words, temp, weak: words.length ? Math.min(...words.map(w => w.level)) : 9, due: words.filter(w => w.due).length, at: words.reduce((m, w) => (w.at && w.at > m ? w.at : m), ''), created: String(mod.created_at ?? '') }
  }).filter(Boolean)
}

/** Модуль опорной фразы или null (своих модулей нет — игра не собирается: новичку «Знакомство») */
export function pickBasePhrase(deps = {}) {
  const list = candidates(deps)
  if (!list.length) return null
  const late = (a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created) || String(a.mod.id).localeCompare(String(b.mod.id))
  list.sort((a, b) => (b.due - a.due) || (a.due ? a.weak - b.weak : 0) || late(a, b))
  return list[0].mod
}

/** Сырой план урока из модуля: { phrase, chunks, translation, words, moduleId } — слова «пора» первыми; модуля нет в данных — null */
export function basePlanOf(mod, deps = {}) {
  const c = candidates(deps).find(x => String(x.mod.id) === String(mod?.id))
  if (!c) return null
  const words = [...c.words.filter(w => w.due), ...c.words.filter(w => !w.due)].slice(0, MAX_BASE_WORDS)
    .map(w => ({ text: w.text, translation: w.translation, level: w.level, due: w.due, lapses: w.lapses }))
  const room = Math.max(0, MAX_BASE_WORDS - words.length)
  words.push(...c.temp.slice(0, room).map(w => ({ text: w.text, translation: w.translation, level: 0, due: false, lapses: 0 }))) // временные слова: ступень 0 (серые), строки в памяти нет — сервер их не пишет
  return { phrase: c.phrase.text, chunks: [c.phrase.text], translation: c.phrase.ru, words, moduleId: c.phrase.id }
}
