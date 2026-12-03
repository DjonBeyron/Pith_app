// Варианты ответа после ПЕРВОЙ заминки в ходе (молчание, непонятный или почти верный ответ): над микрофоном появляются фразы, которые можно сказать, с переводом — как разговорник в руке.
// Бесплатно, звезду не отнимают; до заминки их нет — у ученика есть шанс ответить самому (решение владельца 2026-12-03: «варианты только после молчания или ответа мимо», оба варианта — верные:
// неверный вариант превратил бы сцену в тест). Обычный ход — до двух ВЕРНЫХ ответов (у каждого свой путь сцены); ход с целевой фразой — только её начало (первая ступень подсказки, фразу
// целиком даёт Пит по просьбе); перенос — рамка с пропуском. Свой текст автора: turn.nudge. Перевод ответа — intent.ru. Чистые функции.
import { hintChunk, turnTarget } from './dialogHints.js'
import { asList, lineOf } from './dialogLines.js'

export const OPTIONS_MAX = 2

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export const plainAnswer = say => String(say ?? '').replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim()

const sample = it => it.ideal ?? plainAnswer(asList(it.say)[0]).replace(/\*\*/g, '…')
const item = (text, ru = '') => ({ text, ru })

/** Варианты хода: { lead: 'можно сказать' | 'начни так', items: [{ text, ru }] } или null (подсказывать нечего) */
export function nudgeOptions(turn) {
  if (turn?.nudge) { const l = lineOf(turn.nudge); return { lead: 'подсказка', items: [item(l.text, l.ru ?? '')] } }
  const intents = turn?.intents ?? []
  if (intents.some(i => i.target) && turnTarget(turn)) return { lead: 'начни так', items: [item(`${hintChunk(turn, 1)}…`)] }
  const frame = intents.find(i => i.transfer)
  if (frame) return { lead: 'начни так', items: [item(sample(frame), frame.ru ?? '')] }
  const seen = new Set(), items = []
  for (const it of [...intents.filter(i => i.id === turn?.pickIntent), ...intents]) { // первым — ответ, который Мия выбрала бы сама
    const text = it.retry ? '' : sample(it)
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

