// Шаблон ответа ученика → список конкретных фраз (для закрытого словаря Vosk). Синтаксис — тот же, что у «Сказать фразу» (sayPattern.js):
//   слова   (a|b)   (a|b)?   *   **
// `*` и `**` в словаре Vosk не выразить: вместо них подставляются «слова-заполнители» (fillers) интента. Нет заполнителей — шаблон «открытый»
// (open: true): такой ход идёт на системное распознавание, словарь Vosk для него неполный.
// Чистые функции, без React.
import { parsePattern } from '../../../shared/lib/speech/sayPattern.js'
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'

export const EXPAND_LIMIT = 48 // потолок числа фраз из одного шаблона (комбинаторика не должна раздувать словарь)

/** @returns {{ phrases: string[], open: boolean, error?: string }} фразы — слова через пробел (как tokenize: «i am trying»), без повторов */
export function expandPattern(src, { fillers = [], limit = EXPAND_LIMIT } = {}) {
  const parsed = parsePattern(src)
  if (!parsed.ok) return { phrases: [], open: false, error: parsed.error }
  const fill = fillers.map(f => tokenize(f)).filter(t => t.length)
  let open = false
  let acc = [[]]
  for (const el of parsed.elements) {
    let options
    if (el.kind === 'lit') options = [el.tokens]
    else if (el.kind === 'alt') options = el.optional ? [...el.options, []] : el.options
    else if (fill.length) options = fill
    else { open = true; options = [[]] }
    acc = acc.flatMap(a => options.map(o => [...a, ...o])).slice(0, limit)
  }
  return { phrases: [...new Set(acc.map(a => a.join(' ')).filter(Boolean))], open }
}
