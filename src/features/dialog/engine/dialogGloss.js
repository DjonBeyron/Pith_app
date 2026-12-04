// Перевод слова реплики Мии по тапу (плашка сверху, как перевод слова в ленте): словарик диалога dialog.gloss — { слово: перевод }, ключ — слово строчными без знаков.
// Нет слова в словарике — показывается перевод всей реплики (line.ru). Чистые функции.
import { linesOf } from './dialogLines.js'

/** Слово как ключ словарика: «Mikafe.» → «mikafe», «I'm» → «i'm» */
export const wordKey = w => String(w ?? '').toLowerCase().replace(/[^a-z0-9']+/g, '').replace(/^'+|'+$/g, '')

/** Перевод слова или '' */
export const glossOf = (dialog, word) => dialog?.gloss?.[wordKey(word)] ?? ''

const MIA_LISTS = ['ask', 'rephrase', 'reprompt', 'pick', 'giveUp']
const intentLists = it => [it.react, it.nearPrompt, it.nearRecast, it.confirm]

/** Все слова реплик Мии (ключами), которых нет в словарике — для проверки диалога и теста образца */
export function missingGloss(dialog) {
  const out = new Set()
  const take = list => { for (const l of linesOf(list)) for (const w of l.text.split(/\s+/)) { const k = wordKey(w); if (k && !(k in (dialog.gloss ?? {}))) out.add(k) } }
  for (const t of dialog?.turns ?? []) { for (const k of MIA_LISTS) take(t[k]); for (const it of t.intents ?? []) intentLists(it).forEach(take) }
  for (const k of Object.keys(dialog?.side ?? {})) take(dialog.side[k])
  return [...out].sort()
}
