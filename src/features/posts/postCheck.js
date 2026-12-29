// Проверки поста ленты — чистые функции: чего не хватает озвучке, какая игра получится и что мешает опубликовать.
// lib — библиотека озвучки (Map word_audio: key → { url }); не Map — библиотека не загружена, про озвучку судить нельзя.
// Игра при посте (решение владельца 2026-12-29):
//  • 'race' — настоящая «Встряхни память» на словах поста: нужно ≥ RACE_MIN годных играющих слов, у каждого озвучены слово и перевод
//    голосом Пита. Годное слово: чистая латиница без знаков внутри (ключ слова), не длиннее RACE_MAX_CHARS и RACE_MAX_WORDS слов, не служебное,
//    перевод по-русски и не повторяется (в режиме «Пальцами» переводы — это пилюли);
//  • 'quiz' — лёгкая мини-игра «выбери перевод» внутри поста: нужно ≥ QUIZ_MIN играющих фраз с разными переводами;
//  • 'none' — игры нет (выключена или играть не из чего).
import { wordKey } from '../../shared/lib/wordAudio/wordKey.js'
import { isStopWord } from '../rehearsal/rehearsalStopWords.js'
import { ruKey } from '../pitrace/plan/racePlanReady.js'
import { phrasesOf, postKey } from './postModel.js'
import { POST_TEXTS as T, fill } from './postTexts.js'

export const RACE_MIN = 6        // = raceWords.SPRINT_MIN / introLadder.LADDER_MIN
export const RACE_MAX = 8        // = rehearsalPlan.MAX_PLAN_WORDS
export const RACE_MAX_CHARS = 16 // пилюля игры: длиннее не помещается на дорожке
export const RACE_MAX_WORDS = 2  // в настоящую игру — слово или короткая связка из двух слов; фразы длиннее идут в мини-игру
export const RACE_RU_MAX = 40    // = introLadderOwn.OWN_TRANSLATION_MAX
export const QUIZ_MIN = 2

const has = (lib, key) => !!(key && lib instanceof Map && lib.get(key)?.url)
const ruText = s => String(s ?? '').trim().toLowerCase()

/** Играющие фразы поста без повторов: [{ id, en, ru, key }] (нужны и фраза, и перевод) */
export function playItems(post) {
  const seen = new Set(), out = []
  for (const p of phrasesOf(post)) {
    if (!p.play || !p.ru || !p.key || seen.has(p.key)) continue
    seen.add(p.key); out.push({ id: p.id, en: p.en, ru: p.ru, key: p.key })
  }
  return out
}

/** Играющие слова, годные в настоящую игру: [{ text (ключ слова), translation }] — не больше RACE_MAX */
export function raceItems(post) {
  const used = new Set(), out = []
  for (const it of playItems(post)) {
    const text = wordKey(it.en), tr = ruText(it.ru)
    if (!text || text.length > RACE_MAX_CHARS || text.split(' ').length > RACE_MAX_WORDS || isStopWord(text) || !/[а-яё]/.test(tr) || tr.length > RACE_RU_MAX || used.has(tr)) continue
    used.add(tr); out.push({ text, translation: it.ru.trim() })
  }
  return out.slice(0, RACE_MAX)
}

/** Пойдёт ли пост в настоящую игру по составу слов (без оглядки на озвучку) */
export const raceShaped = post => !!post?.gameEnabled && raceItems(post).length >= RACE_MIN

/**
 * Какая игра получится: { kind: 'race' | 'quiz' | 'none', why, words, items }.
 * why — пояснение админу простыми словами; words — слова настоящей игры; items — фразы мини-игры.
 */
export function gameOf(post, lib) {
  const items = playItems(post), race = raceItems(post)
  if (!post?.gameEnabled) return { kind: 'none', why: T.gameOff, words: [], items: [] }
  const distinct = new Set(items.map(i => ruText(i.ru))).size
  if (race.length >= RACE_MIN) {
    const unvoiced = lib instanceof Map ? race.filter(w => !has(lib, w.text) || !has(lib, ruKey(w.translation))) : race
    if (!unvoiced.length) return { kind: 'race', why: fill(T.gameRace, { n: race.length }), words: race, items }
    return { kind: 'quiz', why: fill(lib instanceof Map ? T.gameQuizUnvoiced : T.gameQuizNoLib, { n: unvoiced.length }), words: [], items }
  }
  if (items.length >= QUIZ_MIN && distinct >= QUIZ_MIN) return { kind: 'quiz', why: fill(T.gameQuizFew, { n: race.length, min: RACE_MIN }), words: [], items }
  return { kind: 'none', why: fill(T.gameNone, { min: QUIZ_MIN }), words: [], items: [] }
}

/** Что осталось озвучить: [{ id, key, text, ru }] — английские фразы поста и (если слов хватает на настоящую игру) переводы голосом Пита; без повторов */
export function voiceJobs(post, lib) {
  const seen = new Set(), out = []
  const add = (id, key, text, ru = false) => { if (!key || seen.has(key) || has(lib, key)) return; seen.add(key); out.push({ id, key, text, ru }) }
  for (const p of phrasesOf(post)) add(p.id, p.key, p.en)
  if (raceShaped(post)) for (const w of raceItems(post)) add(`ru:${w.text}`, ruKey(w.translation), w.translation, true)
  return out
}

/** Адрес озвучки фразы (null — не озвучена или библиотека не загружена) */
export const audioOf = (en, lib) => (lib instanceof Map ? lib.get(postKey(en))?.url ?? null : null)

const place = (i, n, what) => fill(T.place, { slide: i + 1, n: n + 1, what })

/** Что мешает опубликовать: список понятных строк (пусто — можно публиковать) */
export function publishBlockers(post, lib) {
  const out = []
  if (!post.title) out.push(T.blockTitle)
  if (!post.slides.length) out.push(T.blockSlides)
  post.slides.forEach((s, i) => {
    const rows = s.rows ?? s.blocks ?? s.parts
    rows.forEach((r, j) => {
      const what = s.type === 'photo' ? T.whatBlock : s.type === 'formula' ? T.whatPart : T.whatRow
      if (!r.en) out.push(`${place(i, j, what)}: ${T.blockEn}`)
      else if (!postKey(r.en)) out.push(`${place(i, j, what)}: ${T.blockLatin}`)
      if (r.en && !r.ru) out.push(`${place(i, j, what)}: ${T.blockRu}`)
      if (s.type !== 'formula' && !r.img) out.push(`${place(i, j, what)}: ${T.blockImg}`)
      if (s.type === 'photo' && r.ex && !r.exRu) out.push(`${place(i, j, what)}: ${T.blockExRu}`)
    })
  })
  if (!(lib instanceof Map)) out.push(T.blockNoLib)
  else {
    const jobs = voiceJobs(post, lib).filter(j => !j.ru)
    if (jobs.length) out.push(fill(T.blockVoice, { list: jobs.map(j => `«${j.text}»`).join(', ') }))
  }
  if (post.gameEnabled && gameOf(post, lib).kind === 'none') out.push(T.blockGame)
  return out
}
