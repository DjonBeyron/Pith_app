// Второе сообщение Пита после кафе (владелец 2026-12-24): звёзды смайликами по номерам (видно, какой именно нет) и коротко почему. Подсчёт — engine/dialogStars.js:
// дошёл до конца; принёс то, что просил Пит; справился без подсказок. Подробности заказа сюда не пишем — они в первом сообщении (dialogOrderText.js).
// Без родовых форм к ученику. Чистая функция.
import { npcNames, textOf } from '../data/dialogNames.js'

const HEAD = ['Пока без звёзд', 'Одна из трёх', 'Две из трёх', 'Все три']

/** @param {boolean[]} list — звёзды по номерам */
export const starsRow = list => list.map(on => (on ? '⭐' : '☆')).join('')

function secondMiss(stars, dialog) {
  if (stars.missed === 'target') return 'главная фраза пока не прозвучала'
  const what = textOf(dialog, 'starsMissed', 'задание выполнено не до конца')
  if (stars.missed === 'extras') return textOf(dialog, 'starsExtra', 'куплено лишнее')
  return stars.missed === 'both' ? `${what} и есть лишнее` : what
}

/** @returns {string} '' — считать нечего (у итога нет звёзд) */
export function starsText(summary, dialog = null) {
  const stars = summary?.stars
  if (!stars?.list) return ''
  const [done, brought, alone] = stars.list
  const head = `${starsRow(stars.list)} ${HEAD[stars.count] ?? HEAD[0]}`
  if (!done) return `${head}: разговор ${npcNames(dialog, { chat: true }).with} не дошёл до конца, попробуем ещё раз`
  if (brought && alone) return `${head}! Разговор до конца, ${stars.brief ? 'всё как я просил' : 'всё как надо'} и ${stars.hints ? 'всего с одной подсказкой' : 'без подсказок'}`
  const miss = []
  if (!brought) miss.push(secondMiss(stars, dialog))
  if (!alone) miss.push('подсказок пока многовато')
  const good = brought ? (stars.brief ? 'всё как я просил' : 'разговор вышел') : alone ? (stars.hints ? 'почти без подсказок получилось' : 'без подсказок получилось') : 'до конца разговор дошёл'
  const next = !alone && brought ? ', в следующий раз попробуй без них' : ''
  return `${head}: ${good}, а вот ${miss.join(' и ')}${next}`
}
