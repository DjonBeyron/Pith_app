// Распознаватель пишет созвучное слово вместо сказанного («hi» → «high»; журнал владельца 2026-12-18: «говорю hi, пишется другое слово»). Если созвучное слово есть среди
// ответов хода (hints — подсказки хода), а услышанного там нет — показываем и передаём дальше то, что ученик говорил. Чистая функция.
const HOMO = { high: 'hi', hay: 'hey', by: 'bye', buy: 'bye', tanks: 'thanks', to: 'two', too: 'two', for: 'four', know: 'no', yea: 'yeah', piece: 'pizza', pleas: 'please', chees: 'cheese', bought: 'both', boat: 'both' }
const wordsOf = t => String(t ?? '').toLowerCase().match(/[a-z']+/g) ?? []

/** Сказанное над микрофоном — с заглавной буквы (владелец 2026-12-19) */
export const capFirst = s => (s ? s[0].toUpperCase() + s.slice(1) : s)

export function fixHomophones(text, hints) {
  const known = new Set((hints ?? []).flatMap(wordsOf))
  if (!known.size) return String(text ?? '')
  return String(text ?? '').replace(/[A-Za-z']+/g, w => { const l = w.toLowerCase(), to = HOMO[l]; return to && known.has(to) && !known.has(l) ? to : w })
}
