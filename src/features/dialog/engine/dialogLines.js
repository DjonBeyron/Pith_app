// Реплики финала-диалога: строка или { text, ru, audio } → единый вид; выбор варианта по кругу, чтобы одна реплика не звучала дважды подряд.
// Чистые функции, без React.

export const asList = x => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x])

export const lineOf = x => (typeof x === 'string'
  ? { text: x }
  : { text: String(x?.text ?? ''), ...(x?.ru ? { ru: x.ru } : {}), ...(x?.audio ? { audio: x.audio } : {}) })

/** Список реплик (строки или объекты) → массив { text, ru?, audio? } без пустых */
export const linesOf = x => asList(x).map(lineOf).filter(l => l.text.trim())

/**
 * Следующий вариант реплики по кругу. key — «какая реплика» (ход + роль), memory — { [key]: последний индекс }.
 * Первый раз вариант берётся от seed, чтобы разные прохождения начинали с разных вариантов.
 * @returns {{ line: object|null, memory: object }}
 */
export function pickLine(list, key, memory = {}, seed = 0) {
  const lines = linesOf(list)
  if (!lines.length) return { line: null, memory }
  const last = memory[key]
  const idx = last == null ? Math.abs(seed) % lines.length : (last + 1) % lines.length
  return { line: lines[idx], memory: { ...memory, [key]: idx } }
}
