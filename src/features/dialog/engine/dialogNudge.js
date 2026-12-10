// Варианты ответа после ПЕРВОЙ заминки в ходе (молчание, непонятный или почти верный ответ): над микрофоном появляются фразы, которые можно сказать, с переводом — как разговорник в руке.
// Бесплатно, звезду не отнимают; до заминки их нет — у ученика есть шанс ответить самому (решение владельца 2026-12-03: «варианты только после молчания или ответа мимо», оба варианта — верные:
// неверный вариант превратил бы сцену в тест). Обычный ход — до двух ВЕРНЫХ ответов (у каждого свой путь сцены); ход с целевой фразой — только её начало (первая ступень подсказки, фразу
// целиком даёт Пит по просьбе); перенос — рамка с пропуском. Свой текст автора: turn.nudge. Перевод ответа — intent.ru. Чистые функции.
import { hintChunk, turnTarget } from './dialogHints.js'
import { lineOf } from './dialogLines.js'
import { plainAnswer, sampleOf } from './dialogParts.js'

export const OPTIONS_MAX = 2
export const OPTIONS_MAX_PARTS = 3

export { plainAnswer }
// Другие формы ответа: intent.also; нет (диалог сохранён раньше, чем появилось поле) и ответ у хода один — пилюли того же шага репетиции (dialog.lesson, шаг с id хода)
const low = t => String(t).toLowerCase().replace(/[^a-z' ]/g, '').trim()
const alsoOf = (turn, it, lesson) => (Array.isArray(it.also) ? it.also : (lesson?.steps?.find(s => s.id === turn.id)?.pills ?? []).map(p => p.en).filter(t => t && low(t) !== low(sampleOf(it))))
const item = (text, ru = '', icon = null) => ({ text, ru, ...(icon ? { icon } : {}) })

/** Варианты хода: { lead: 'можно сказать' | 'начни так', items: [{ text, ru, icon? }] } или null (подсказывать нечего).
 *  parts — режим частей (dialogParts.js): ВСЕ ведущие дальше ответы хода целиком вместе с их другими формами intent.also (до трёх, в порядке автора), с картинкой ответа (intent.icon) и БЕЗ перевода (владелец 2026-12-09: после репетиции перевод — уже лишняя подпорка) */
export function nudgeOptions(turn, parts = false, lesson = null) {
  if (turn?.nudge) { const l = lineOf(turn.nudge); return { lead: 'подсказка', items: [item(l.text, l.ru ?? '')] } }
  const intents = turn?.intents ?? []
  if (parts) {
    const open = intents.filter(i => !i.retry && i.hint !== false)
    const items = open.flatMap(i => [sampleOf(i), ...alsoOf(turn, i, open.length === 1 ? lesson : null)].map(t => item(t, '', i.icon ?? null))) // also — другие формы того же ответа (Hi / Hey): те же варианты, что ученик видел на репетиции
    return items.length ? { lead: 'можно сказать', items: items.slice(0, OPTIONS_MAX_PARTS) } : null
  }
  if (intents.some(i => i.target) && turnTarget(turn)) return { lead: 'начни так', items: [item(`${hintChunk(turn, 1)}…`)] }
  const frame = intents.find(i => i.transfer)
  if (frame) return { lead: 'начни так', items: [item(sampleOf(frame), frame.ru ?? '')] }
  const seen = new Set(), items = []
  for (const it of [...intents.filter(i => i.id === turn?.pickIntent), ...intents]) { // первым — ответ, который Мия выбрала бы сама
    const text = it.retry ? '' : sampleOf(it)
    if (text && !seen.has(text)) { seen.add(text); items.push(item(text, it.ru ?? '')) }
  }
  return items.length ? { lead: 'можно сказать', items: items.slice(0, OPTIONS_MAX) } : null
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

/** Те же варианты — сообщениями Пита (всплывают у его аватара по очереди и остаются в его чате): «скажи: A pizza please (пиццу, пожалуйста)», «или: Yes (да)» */
export function nudgeNotes(turn) {
  const o = nudgeOptions(turn)
  if (!o) return []
  const lead = o.lead === 'можно сказать' ? 'скажи' : o.lead
  return o.items.map((it, i) => `${i ? 'или' : lead}: ${cap(it.text)}${it.ru ? ` (${it.ru})` : ''}`)
}

