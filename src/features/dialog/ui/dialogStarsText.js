// Второе сообщение Пита после кафе (владелец 2026-12-23): звёзды смайликами и простыми словами, почему столько. В самой сцене звёзд не видно, подсчёт прежний (engine/dialogStars.js):
// 1 — Мия поняла хотя бы один ответ; 2 — слово фразы (target) прозвучало без готового образца Пита; 3 — конструкция в новой ситуации (transfer) без образца,
// а в диалоге без переноса — сцена пройдена до конца. Перевод и варианты ответа звёзд не отнимают, поэтому про них не говорим. Без родовых форм к ученику. Чистая функция.
import { MAX_LEVEL } from '../engine/dialogHints.js'

const HEAD = ['В этот раз без звёзд.', 'Пока одна из трёх.', 'Две из трёх.', 'Все три!']
const NTH = ['Первую', 'Вторую', 'Третью']

export const starsRow = count => '⭐'.repeat(count) + '☆'.repeat(Math.max(0, 3 - count))

/** @returns {string} '' — считать нечего (у итога нет звёзд) */
export function starsText(summary, dialog = null) {
  const stars = summary?.stars
  if (!stars) return ''
  const parts = [...(dialog?.target?.parts ?? [])].sort((a, b) => a.length - b.length)
  const main = parts[0] ?? dialog?.target?.phrase
  const hasTransfer = (dialog?.turns ?? []).some(t => (t.intents ?? []).some(i => i.transfer))
  const names = [null, main ? `«${main}»` : 'фраза модуля', parts.length > 1 ? `«${parts.at(-1)}»` : 'фраза в новой ситуации']
  const head = `${starsRow(stars.count)} ${HEAD[stars.count] ?? HEAD[0]}`
  if (!stars.list?.[0]) return `${head} Мия пока не поняла ни одного ответа. Ничего, попробуем ещё`
  if (stars.count >= 3) return `${head} Мия тебя поняла, а ${hasTransfer ? `${names[1]} и ${names[2]} звучали как надо` : `${names[1]} и вся сцена — как надо`}`
  const forced = i => (summary.targetHits ?? []).some(h => h.role === (i === 1 ? 'target' : 'transfer') && h.help >= MAX_LEVEL)
  const miss = [1, 2].filter(i => !stars.list[i])
  if (!hasTransfer && miss.includes(2)) return `${head} Мия тебя поняла. Дойди в следующий раз до конца сцены`
  if (miss.length === 1) {
    const i = miss[0]
    return forced(i) ? `${head} ${NTH[i]} забрала подсказка на ${names[i]}, в следующий раз попробуй без неё` : `${head} Не хватило ${names[i]}, в следующий раз вверни это в разговор`
  }
  return `${head} Мия тебя поняла, а вот ${miss.map(i => (forced(i) ? `${names[i]} без моей подсказки` : names[i])).join(' и ')} ещё впереди`
}
