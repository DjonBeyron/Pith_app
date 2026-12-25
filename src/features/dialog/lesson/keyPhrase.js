// Ключевая фраза модуля в репетиции (владелец 2026-12-17: «I'm trying to должна быть выделена особым цветом»). Чистые функции, без React.
// Сравнение без учёта регистра и вида апострофа (' и ’). Нет фразы — подсветки нет.
const norm = s => String(s ?? '').toLowerCase().replace(/[\u2019\u2018\u02bc`]/g, "'")
const bare = s => norm(s).replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')

/** Текст → куски [{ text, key }]: обычные и ключевые (подряд идущие совпадения, текст склеивается обратно без потерь) */
export function splitKey(text, key) {
  const src = String(text ?? ''), k = norm(key).trim()
  if (!k) return [{ text: src, key: false }]
  const low = norm(src), out = []
  let at = 0
  for (let hit = low.indexOf(k); hit >= 0; hit = low.indexOf(k, at)) {
    if (hit > at) out.push({ text: src.slice(at, hit), key: false })
    out.push({ text: src.slice(hit, hit + k.length), key: true })
    at = hit + k.length
  }
  if (at < src.length) out.push({ text: src.slice(at), key: false })
  return out.length ? out : [{ text: src, key: false }]
}

/** Слова (токены) фразы сверху → [true | false] на каждое слово: входит в ключевую фразу (слова подряд, знаки по краям слов не мешают) */
export function keyMask(tokens, key) {
  const words = String(key ?? '').split(/\s+/).map(bare).filter(Boolean), mask = tokens.map(() => false)
  if (!words.length) return mask
  const t = tokens.map(bare)
  for (let i = 0; i + words.length <= t.length; i += 1) {
    if (words.every((w, j) => t[i + j] === w)) { for (let j = 0; j < words.length; j += 1) mask[i + j] = true; i += words.length - 1 }
  }
  return mask
}

/** Фразы модуля из данных финала: ключ урока (lesson.key), части целевой фразы (target.parts) и сама целевая фраза; длинные — первыми; с «I'm» ищется и «I am» */
export function modulePhrases(key, target) {
  const list = [key, ...(Array.isArray(target?.parts) ? target.parts : []), target?.phrase].map(s => norm(s).replace(/[.!?…]+$/, '').trim()).filter(Boolean)
  const all = list.flatMap(s => [s, s.replace(/\bi'm\b/g, 'i am'), s.replace(/\bi am\b/g, "i'm")])
  return [...new Set(all)].sort((a, b) => b.length - a.length)
}
