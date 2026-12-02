// Тексты итога финала-диалога (по-русски: итог — служебный экран, не реплика сцены). Чистые функции.

/** Строка про билет: ticket — ответ award_module_ticket; hints — потрачено огоньков */
export function ticketLine(ticket, hints, finalTicket) {
  if (!finalTicket) return null
  if (ticket?.ok) return { tone: 'ok', text: ticket.clean ? 'Золотой билет получен — «Чистый финал»: без подсказок!' : 'Золотой билет получен' }
  if (ticket?.reason === 'already') return { tone: 'muted', text: 'Билет за этот модуль у тебя уже есть' }
  if (ticket?.reason === 'hints' || hints > 3) return { tone: 'muted', text: 'Подсказок больше трёх — билет в этот раз не выдаётся, пройди финал ещё раз' }
  return { tone: 'muted', text: 'Билет сейчас выдать не получилось' }
}

/** Одно замечание Пита (по замеру в сцене) — пока строкой в итоге; позже оно пойдёт сообщением в общий чат с Питом */
export function noteLine(note) {
  if (!note) return null
  if (note.kind === 'article') return `Пит заметил: слово «${note.word}» (артикль) иногда пропускалось. Мелочь, но в живой речи звучит иначе`
  if (note.kind === 'assisted') return 'В одном месте Пит подсказал фразу целиком — повтори её завтра сам'
  return null
}

/** Сколько ходов с целевой фразой прошли без помощи: «2 из 2» — для итога */
export function independenceLine(targetHits) {
  if (!targetHits?.length) return null
  const alone = targetHits.filter(h => h.help === 0).length
  return `Сам(а), без подсказок: ${alone} из ${targetHits.length}`
}
