// Тихая подсказка Пита после ПЕРВОЙ заминки в ходе (молчание, непонятный или почти верный ответ): Пит сам пишет в мини-чат, что можно сказать. Бесплатно — это опора, а не «помощь по просьбе»
// (правила финала: «Помощь — только от Пита», «Автоподсказка после первой заминки»). Ход с целевой фразой — начало фразы (первая ступень подсказки), перенос — рамка с пропуском, обычный
// ход — варианты ответа. Автор может задать свой текст: turn.nudge. Объяснение по-русски, говорить — по-английски. Чистые функции.
import { hintChunk, turnTarget } from './dialogHints.js'
import { asList, lineOf } from './dialogLines.js'

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export const plainAnswer = say => String(say ?? '').replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim()

const sample = it => it.ideal ?? plainAnswer(asList(it.say)[0]).replace(/\*\*/g, '…')

/** Текст тихой подсказки хода или '' (подсказывать нечего) */
export function nudgeText(turn) {
  if (turn?.nudge) return lineOf(turn.nudge).text
  const intents = turn?.intents ?? []
  if (intents.some(i => i.target) && turnTarget(turn)) return `начни так: ${hintChunk(turn, 1)}…`
  const frame = intents.find(i => i.transfer)
  if (frame) return `начни так: ${sample(frame)}`
  const options = [...new Set(intents.filter(i => !i.retry).map(sample).filter(Boolean))].slice(0, 3)
  return options.length ? `скажи: ${options.join(' или ')}` : ''
}
