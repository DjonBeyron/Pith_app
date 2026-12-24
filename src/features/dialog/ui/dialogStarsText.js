// Сообщение Пита после кафе, ПЕРЕД сводкой (владелец 2026-12-23): сколько звёзд и почему. В самой сцене звёзд больше не видно, подсчёт прежний (engine/dialogStars.js):
// 1 — Мия поняла хотя бы один ответ; 2 — слово фразы (target) прозвучало без готового образца Пита; 3 — конструкция в новой ситуации (transfer) без образца,
// а в диалоге без переноса — сцена пройдена до конца. Перевод и варианты ответа звёзд не отнимают, поэтому про них не говорим. Без родовых форм к ученику. Чистая функция.
import { MAX_LEVEL } from '../engine/dialogHints.js'

const HEAD = ['Звёзд пока нет', 'Одна звезда из трёх', 'Две звезды из трёх', 'Все три звезды']

/** @returns {string} '' — считать нечего (у итога нет звёзд) */
export function starsText(summary, dialog = null) {
  const stars = summary?.stars
  if (!stars) return ''
  const parts = [...(dialog?.target?.parts ?? [])].sort((a, b) => a.length - b.length)
  const main = parts[0] ?? dialog?.target?.phrase
  const hasTransfer = (dialog?.turns ?? []).some(t => (t.intents ?? []).some(i => i.transfer))
  const main2 = main ? `«${main}»` : 'фразу модуля'
  const next = parts.length > 1 ? `«${parts.at(-1)}»` : 'фразу в новой ситуации'
  const why = role => ((summary.targetHits ?? []).some(h => h.role === role && h.help >= MAX_LEVEL) ? 'только по моему образцу' : 'пока не прозвучало')
  const how = role => (Math.min(...(summary.targetHits ?? []).filter(h => h.role === role).map(h => h.help)) === 0 ? 'без подсказок' : 'с намёком, но не по готовому образцу') // в «картинке» такая фраза помечена «с подсказкой»
  const rows = [
    { got: 'ответ, который Мия поняла', miss: 'понятного Мии ответа пока не было' },
    { got: `${main2} ${how('target')}`, miss: `${main2} ${why('target')}` },
    hasTransfer ? { got: `${next} ${how('transfer')}`, miss: `${next} ${why('transfer')}` } : { got: 'сцену до конца', miss: 'сцена не пройдена до конца' },
  ]
  const got = rows.filter((_, i) => stars.list?.[i]).map(r => `за ${r.got}`)
  const miss = rows.filter((_, i) => !stars.list?.[i]).map(r => r.miss)
  const head = HEAD[stars.count] ?? HEAD[0]
  const first = got.length ? `${head}: ${got.join(', ')}.` : `${head}.`
  return miss.length ? `${first} Не хватило: ${miss.join('; ')}.` : first
}
