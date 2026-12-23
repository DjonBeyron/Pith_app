// Две фразы в облачке Мии (владелец 2026-12-21: «перенести второе предложение на вторую строку, если позволяет ширина»): чистое разбиение на предложения.
const END = /[.!?…]+["'»)\]]*\s*$/

/** Слова по порядку → [[номера слов], …] по предложениям: предложение кончается словом на . ! ? … */
export function sentencesOf(tokens) {
  const out = []
  let cur = []
  tokens.forEach((t, i) => { cur.push(i); if (END.test(t)) { out.push(cur); cur = [] } })
  if (cur.length) out.push(cur)
  return out
}

/** Строка (русский перевод) → предложения без потери текста */
export function splitSentenceText(text) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean)
  return sentencesOf(words).map(ix => ix.map(i => words[i]).join(' '))
}
