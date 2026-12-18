// «Что не прозвучало»: слова эталонной фразы ответа (intent.ideal), которых нет в сказанном. Нужно разбору Пита после сцены (владелец 2026-12-18:
// «Пит не показывает в сводке пропущенные мной слова»). Раньше записывались только артикли (articleOmitted), остальное терялось. Чистая функция.
import { tokenize, matchPhrase } from '../../../shared/lib/speech/speechMatch.js'
import { fixHeard, NEAR_RATIO } from './dialogJudge.js'

/** Одна форма эталона против услышанного → { words: [{ w, miss }], missed, ratio }; w — слово эталона как написано, miss — не прозвучало */
function compare(form, heard) {
  const r = matchPhrase(form, heard)
  const raw = String(form).split(/\s+/).filter(Boolean)
  const counts = raw.map(w => tokenize(w).length)
  const aligned = counts.reduce((a, b) => a + b, 0) === r.items.length
  const units = aligned ? raw : r.items.map(it => it.word)
  let at = 0
  const words = units.map((w, i) => {
    const n = aligned ? counts[i] : 1
    const own = r.items.slice(at, at + n)
    at += n
    return { w, miss: own.length > 0 && own.every(it => !it.ok) }
  })
  return { words, missed: words.filter(x => x.miss).length, ratio: r.ratio }
}

/**
 * Пропуски в ответе ученика. Из эталона и других принятых форм (also) берём ближайшую к сказанному (меньше пропусков), чтобы «one pizza please»
 * не получало «пропущено A». Возвращает слова эталона по порядку или null: у ответа нет эталона, всё сказано, либо сказанное слишком далеко
 * от эталона (ответ-«подстановка» вроде «no thanks i have a meeting» — сравнивать не с чем).
 * @param {{ ideal?: string, also?: string[] }|null} intent
 * @param {string} heard
 * @returns {{ w: string, miss: boolean }[]|null}
 */
export function missedWords(intent, heard) {
  if (!intent?.ideal || !tokenize(heard).length) return null
  const forms = [intent.ideal, ...(intent.also ?? [])].filter(f => typeof f === 'string' && f.trim())
  const texts = [...new Set([String(heard), fixHeard(heard)])]
  let best = null
  for (const f of forms) for (const t of texts) {
    const c = compare(f, t)
    if (!best || c.missed < best.missed || (c.missed === best.missed && c.ratio > best.ratio)) best = c
  }
  if (!best || !best.missed || best.ratio < NEAR_RATIO) return null
  return best.words
}
