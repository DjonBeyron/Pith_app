// Свои слова в форме «Лесенка первой игры» — чистая часть: слова, которых нет в модулях (заготовленный набор владельца).
// Слово, перевод и уровень задаёт админ; озвучка — в общей библиотеке word_audio теми же ключами, что у слов модулей.
// Годится ли своё слово в игру, решает та же функция, что в игре (pitrace/intro/introLadder.whyNot + introLadderOwn.ownCandidate).
import { wordKey, cleanWordText } from '../../../shared/lib/wordAudio/wordKey.js'
import { isStopWord } from '../../rehearsal/rehearsalStopWords.js'
import { ruKey } from '../../pitrace/plan/racePlanReady.js'
import { whyNot, LADDER_MAX, LADDER_LEVELS as CEFR } from '../../pitrace/intro/introLadder.js'
import { ownTranslation, ownCandidate, OWN_TRANSLATION_MAX } from '../../pitrace/intro/introLadderOwn.js'

export { OWN_TRANSLATION_MAX }
export const isOwn = row => !!row?.translation

/** Что озвучено у своего слова: { word, ru } — записи библиотеки ({ key, text, url | null }) для слова и для перевода голосом Пита */
export function ownVoice(row, lib) {
  const of = (key, text) => ({ key, text, url: (lib instanceof Map && key && lib.get(key)?.url) || null })
  return { word: of(wordKey(row.word), row.word), ru: of(ruKey(row.translation), row.translation) }
}

/** Своё слово для показа: { translation, moduleTitle, own, voice, why } — why простыми словами (null — годится) */
export function ownView(row, pool, lib) {
  const c = ownCandidate(row, [], lib), voice = ownVoice(row, lib)
  let why = whyNot(c)
  if (why === 'служебное слово') why = 'служебное слово (the, a, to…) — в игре таких не бывает'
  else if (why) why = !voice.word.url && !voice.ru.url ? 'не озвучены ни слово, ни перевод — нажми «Озвучить»' : !voice.word.url ? 'слово не озвучено — нажми «Озвучить»' : 'перевод не озвучен голосом Пита — нажми «Озвучить»'
  const twin = pool.find(p => p.word === row.word && p.translation === row.translation)
  return { translation: row.translation, moduleTitle: twin?.moduleTitle ?? '', own: true, voice, why }
}

/** Можно ли добавить своё слово: текст ошибки простыми словами или null */
export function ownError({ word, translation, level }, rows = []) {
  const key = wordKey(word), tr = ownTranslation(translation)
  if (!cleanWordText(word)) return 'Напиши слово по-английски'
  if (!key) return 'Слово — только латинскими буквами (можно пробел, дефис и апостроф)'
  if (isStopWord(key)) return 'Это служебное слово (the, a, to…) — в игре таких не бывает'
  if (!tr) return 'Напиши перевод'
  if (!/[а-яё]/i.test(tr)) return 'Перевод — по-русски: его произносит Пит'
  if (rows.some(r => r.word === key)) return 'Это слово уже есть в лесенке'
  if (!CEFR.includes(level)) return 'Выбери уровень слова'
  if (rows.length >= LADDER_MAX) return `В лесенке уже ${LADDER_MAX} слов — убери одно, чтобы добавить другое`
  return null
}

/** Добавить своё слово (ошибка — список не меняется) */
export function addOwnRow(rows, draft) {
  if (ownError(draft, rows)) return rows
  return [...rows, { word: wordKey(draft.word), level: draft.level, moduleId: null, translation: ownTranslation(draft.translation) }]
}

/** Что осталось озвучить у своих слов: [{ word, key, text }] — слово и перевод отдельными записями, без повторов */
export function voiceJobs(rows, lib) {
  const seen = new Set(), out = []
  for (const r of rows.filter(isOwn)) for (const v of Object.values(ownVoice(r, lib))) {
    if (!v.key || v.url || seen.has(v.key)) continue
    seen.add(v.key); out.push({ word: r.word, key: v.key, text: v.text })
  }
  return out
}
