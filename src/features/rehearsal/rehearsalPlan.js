// План репетиции (RehearsalPlan, CONCEPT_REHEARSAL.md §4): что репетируем в одной сессии. Поставщик плана — planFor(source) (rehearsalFixtures.js): сейчас фикстура, потом память слов и фраз, потом нода.
// Сценарий от источника не зависит. Чистые функции — проверяются тестами.
//   { phrase: 'I'm | trying | to learn', translation, lang, chunks: ['I'm','trying','to learn'],
//     words: [{ text, translation, due, lapses, confusers: [≤2 слова-двойника], level: 0–4 (ступень памяти слова, как --lvl0…--lvl4; нет — 1; потом из word_memory.step / settled_on) }],
//     run: номер запуска в одном тапе (нет — 0; «Ещё минутку?» даёт 1, 2…; по нему реплики старта и итога — rehearsalLines.sessionLine),
//     seed: 'строка семени случайностей внутри актов (rehearsalSeed.js; нет в JSON — «дата|фраза»)', stressed: [номера ударных кусков, пока вручную], audio: { phrase: { url, timings } | null, words: 'lib' }, source: 'sim' | 'memory' | 'node' }
//   Гонка (game: 'race'): extraWords — слова добора, phrases — фразы этапа 2 [{ id, text, key, words: [{ text, translation, level }], ru, own, level, audio }] ≤ 6 (источник 'memory' — memoryPlan / buildMemoryPlan)
import { parsePhrase, normText, MAX_CONFUSERS } from '../player/modules/rotate-phone/wordLaneRecipe.js'
import { SLOT_COUNT } from '../player/modules/rotate-phone/wordLaneTimeline.js'
import { ONLY_IDS } from './rehearsalOnly.js'
import { isRound } from '../pitrace/raceOnly.js'
import { cleanSeed, seedFor } from './rehearsalSeed.js'
import { isStopWord } from './rehearsalStopWords.js'
import { normalizePhrases } from '../pitrace/plan/racePhraseNorm.js'
import { buildMemoryPlan } from '../pitrace/plan/racePlanMemory.js'
import { resumeFields } from '../pitrace/raceLeave.js'

export const SOURCES = ['sim', 'memory', 'node']
export const MAX_PLAN_WORDS = 8
export const MAX_INTRO_WORDS = 15 // игра-знакомство (raw.intro): лесенка до трёх слов на ступень — «с нуля» и A1…B2 (pitrace/intro/introLadder.LADDER_MAX)
export const MAX_WARMUP = 12       // потолок слов в разминке (слов фразы бывает больше; сверх потолка отрезаются слова без «к повтору»)
export const MAX_DISCERN = 2       // слов в акте «Различи»

const clean = v => String(v ?? '').trim().slice(0, 80)

/** Ступень памяти слова 0–4 (цвет --lvl0…--lvl4); не число — 1 (новое) */
const levelOf = v => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(4, Math.max(0, Math.floor(Number(v)))) : 1)

function normalizeWord(raw) {
  const text = clean(raw?.text)
  if (!text) return null
  const seen = new Set([normText(text)])
  const confusers = []
  for (const c of Array.isArray(raw?.confusers) ? raw.confusers : []) {
    const w = clean(c)
    const key = normText(w)
    if (!key || seen.has(key)) continue
    seen.add(key); confusers.push(w)
    if (confusers.length >= MAX_CONFUSERS) break
  }
  return { text, translation: clean(raw?.translation), due: !!raw?.due, lapses: Math.max(0, Math.floor(Number(raw?.lapses) || 0)), confusers, level: levelOf(raw?.level), ...(clean(raw?.say) ? { say: clean(raw.say) } : {}) } // say — что Пит произносит вместо перевода («Репетиция заказа»: «как сказать большая»)
}

/** Что угодно (JSON из админки, фикстура) → план или null, если нет ни одного куска. Куски: chunks или phrase через «|» (до трёх) */
export function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object') return null
  const fromChunks = Array.isArray(raw.chunks) ? raw.chunks.map(clean).filter(Boolean).slice(0, SLOT_COUNT) : []
  const chunks = fromChunks.length ? fromChunks : parsePhrase(raw.phrase)
  if (!chunks.length) return null
  const words = (Array.isArray(raw.words) ? raw.words : []).map(normalizeWord).filter(Boolean).slice(0, raw.intro === true ? MAX_INTRO_WORDS : MAX_PLAN_WORDS)
  const stressed = [...new Set((Array.isArray(raw.stressed) ? raw.stressed : []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < chunks.length))]
  const phrase = raw.audio?.phrase
  return {
    phrase: chunks.join(' | '),
    seed: cleanSeed(raw.seed) ?? seedFor(chunks.join(' | ')), // случайность внутри актов (CONCEPT_REHEARSAL.md §8): одно семя — одна сессия; нет в JSON — от даты и фразы
    translation: clean(raw.translation),
    lang: clean(raw.lang) || 'en-US',
    chunks,
    words,
    stressed,
    audio: { phrase: phrase && typeof phrase.url === 'string' && phrase.url ? { url: phrase.url, timings: Array.isArray(phrase.timings) ? phrase.timings : [] } : null, words: 'lib' },
    source: SOURCES.includes(raw.source) ? raw.source : 'node',
    ...(Math.floor(Number(raw.run)) > 0 ? { run: Math.floor(Number(raw.run)) } : {}), // «Ещё минутку?»: не первый запуск в тапе (rehearsalCfg.nextPlan)
    ...(ONLY_IDS.includes(raw.only) ? { only: raw.only } : {}), // «Шлифовка репетиции»: играть только этот этап (rehearsalOnly.js)
    ...(raw.game === 'race' ? { game: 'race', ...(isRound(raw.round) ? { round: raw.round } : {}), extraWords: (Array.isArray(raw.extraWords) ? raw.extraWords : []).map(normalizeWord).filter(Boolean).slice(0, 12), phrases: normalizePhrases(raw.phrases), ...(raw.starter ? { starter: true, exam: (Array.isArray(raw.exam) ? raw.exam : []).map(normalizeWord).filter(Boolean).slice(0, 6), examLeft: Math.max(0, Math.floor(Number(raw.examLeft) || 0)) } : {}), ...(raw.memoryWrite === false ? { memoryWrite: false } : {}), ...(raw.moduleId != null ? { moduleId: String(raw.moduleId) } : {}), ...(raw.intro === true ? { intro: true, ...(raw.post === true ? { post: true } : {}), ...(Array.isArray(raw.introLevels) ? { introLevels: raw.introLevels.map(String).slice(0, MAX_INTRO_WORDS) } : {}) } : {}), ...resumeFields(raw) } : {}), // resumeFields — «Продолжить игру»: startAt и resume.sent (pitrace/raceLeave.js); «Встряхнём память» (features/pitrace): game, round — один раунд (raceOnly.js), extraWords — слова с переводом, которыми добирают «Разгон», phrases — фразы этапа 2 (pitrace/plan/racePhraseNorm.js); starter — прод-план (добор только стартовым набором; exam — слова экзамена Мии, boss/examWords.js), memoryWrite: false — режим теста админа (память не пишется), moduleId — модуль опорной фразы (plan/racePlanGame.js)
  }
}

/** План из памяти (источник 'memory', CONCEPT_RACE.md → «Данные: план из памяти»): план урока base + загруженные данные deps (pitrace/plan/racePlanSources.js) → нормализованный план с phrases и extraWords; нет кусков — null */
export const memoryPlan = (base, deps) => normalizePlan(buildMemoryPlan({ base, deps }))

/** Слова куска (по пробелам, без знаков по краям) */
export const wordsOfChunk = chunk => String(chunk ?? '').split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')).filter(Boolean)

/** В каком куске слово: по токенам, потом по вхождению; −1 — слова во фразе нет */
export function laneOfWord(chunks, text) {
  const key = normText(text)
  if (!key) return -1
  const i = chunks.findIndex(c => normText(c).split(' ').includes(key))
  return i >= 0 ? i : chunks.findIndex(c => normText(c).includes(key))
}

const same = (a, b) => normText(a) === normText(b)

/** Слова фразы без повторов (по порядку в фразе; «I'm» и «i'm» — одно слово) */
export function phraseWords(chunks) {
  const out = []
  for (const t of chunks.flatMap(wordsOfChunk)) if (normText(t) && !out.some(x => same(x, t))) out.push(t)
  return out
}

/**
 * Слова разминки (акт 1; v3.3.87, решение владельца): ТОЛЬКО слова с карточкой (в плане есть слово с переводом), без служебных слов (rehearsalStopWords.js: to, a, the, is …) — даже если карточка для них есть.
 * Слову без карточки дорожке нечего подписать, поэтому в разминку оно не идёт. Исключение — фраза из ОДНОГО слова: оно идёт всегда (над ним перевод всей фразы). Повторы слов фразы схлопнуты.
 * Карточки, чьего слова нет во фразе дословно, тоже идут в разминку (в конец). Порядок: «к повтору» первыми, потом остальные, внутри — как во фразе; порядок сессии потом задаёт orderWarmup. Не больше MAX_WARMUP.
 * У каждого — дорожка (lane): кусок, в котором оно стоит. Одно слово во фразе — одна дорожка по центру.
 */
export function warmupWords(plan) {
  const n = plan.chunks.length
  const tokens = phraseWords(plan.chunks)
  const lone = n === 1 && tokens.length === 1 // одно слово: карточка не нужна, перевод — перевод фразы
  const cards = plan.words.filter(w => !tokens.some(t => same(t, w.text)))
  const bare = t => ({ text: t, translation: '', due: false, lapses: 0, confusers: [] })
  const all = [...tokens.map(t => plan.words.find(w => same(w.text, t)) ?? (lone ? bare(t) : null)), ...cards]
    .filter(w => w && (lone || (w.translation && !isStopWord(w.text))))
  return [...all.filter(w => w.due), ...all.filter(w => !w.due)].slice(0, MAX_WARMUP).map((w, i) => {
    const at = laneOfWord(plan.chunks, w.text)
    return { ...w, lane: n === 1 ? 1 : at >= 0 ? at : i % n }
  })
}

/** Слова акта «Различи»: те, у кого есть двойники (до MAX_DISCERN) */
export const discernWords = plan => plan.words.filter(w => w.confusers.length).slice(0, MAX_DISCERN).map(w => ({ ...w, lane: laneOfWord(plan.chunks, w.text) }))

/** Тексты, которые должна озвучить библиотека слов: куски, слова плана, двойники, слова фразы */
export function planTexts(plan) {
  const out = [...plan.chunks, ...plan.words.map(w => w.text), ...plan.words.flatMap(w => w.confusers), ...plan.chunks.flatMap(wordsOfChunk)]
  const seen = new Set()
  return out.filter(t => { const k = normText(t); if (!k || seen.has(k)) return false; seen.add(k); return true })
}
