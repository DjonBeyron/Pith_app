// Уровень английского слова по словарю CEFR-J (A1–B2) — подсказка для формы «Лесенка первой игры». Чистые функции.
// Данные — cefrj-words.json (собирает scripts/build-cefr-words.mjs из CEFR-J Wordlist 1.5); грузятся лениво (loadCefr.js).
// Слова уровней C1/C2 в словаре нет: не нашли — подсказки нет, уровень выбирает админ.
import { wordKey } from '../../../../shared/lib/wordAudio/wordKey.js'

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2']

/** Данные словаря { A1: 'a|able|…', … } → Map слово → уровень */
export function buildCefr(data) {
  const map = new Map()
  for (const level of CEFR_LEVELS) for (const w of String(data?.[level] ?? '').split('|')) if (w && !map.has(w)) map.set(w, level)
  return map
}

const undouble = s => (/([b-df-hj-np-tv-z])\1$/.test(s) ? s.slice(0, -1) : s)

/** Начальные формы, в которых слово может стоять в словаре: само слово, потом без окончаний -s / -es / -ies / -ed / -ing / 's */
export function baseForms(word) {
  const w = wordKey(word)
  if (!w) return []
  const out = [w]
  const add = (...xs) => { for (const x of xs) if (x && x.length > 1 && !out.includes(x)) out.push(x) }
  if (w.endsWith("'s")) add(w.slice(0, -2))
  if (w.endsWith('ies')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('es')) add(w.slice(0, -2))
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1))
  if (w.endsWith('ied')) add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ed')) add(w.slice(0, -2), w.slice(0, -1), undouble(w.slice(0, -2)))
  if (w.endsWith('ing')) add(w.slice(0, -3), `${w.slice(0, -3)}e`, undouble(w.slice(0, -3)))
  return out
}

/** Уровень слова: { level, base } (base — форма, найденная в словаре: meets → meet) или null — в словаре нет */
export function cefrLevel(word, map) {
  if (!(map instanceof Map)) return null
  for (const base of baseForms(word)) if (map.has(base)) return { level: map.get(base), base }
  return null
}
