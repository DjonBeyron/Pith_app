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
// tr — русский перевод ответа отдельным полем (кнопка «перевод» у подсказок, DialogVisual); ru — подпись в пузырьке (в режиме частей пустая)
const item = (text, ru = '', icon = null, tr = ru) => ({ text, ru, tr, ...(icon ? { icon } : {}) })

export const BRANCH_MAX = 3
/** Перевод конструкции с ветками (владелец 2026-12-18): целые переводы веток («я стараюсь экономить», «я стараюсь есть меньше сахара») делятся по словам на общее начало («я стараюсь») и
 *  продолжения («экономить», «есть меньше сахара»). Общего начала нет, или у какой-то ветки после него ничего не остаётся — начало без перевода, у веток целые переводы.
 *  Возвращает { stem: 'я стараюсь…' | '', rest: ['… экономить', …] } (rest — по порядку входа). */
export function splitFrameTr(full) {
  const words = full.map(t => String(t ?? '').trim().split(/\s+/).filter(Boolean))
  const whole = { stem: '', rest: words.map(w => w.join(' ')) }
  if (words.length < 2 || words.some(w => !w.length)) return whole
  let n = 0
  while (words.every(w => w[n] && w[n].toLowerCase() === words[0][n].toLowerCase())) n++
  if (!n || words.some(w => w.length <= n)) return whole
  return { stem: `${words[0].slice(0, n).join(' ')}…`, rest: words.map(w => `… ${w.slice(n).join(' ')}`) }
}
/** Конструкция и её ветки (владелец 2026-12-11: «основную конструкцию показывать и разветвления»): несколько ответов хода начинаются одинаково («I'm trying to» + причина) — первой строкой начало
 *  («I'm trying to…», stem), ниже продолжения («… save money», branch; full — ответ целиком). Меньше двух таких ответов — null (обычные варианты) */
export function frameOptions(open) {
  const list = open.filter(i => i.transfer && i.fillers?.length === 1 && low(sampleOf(i)).endsWith(low(i.fillers[0])))
  if (list.length < 2) return null
  const cut = i => sampleOf(i).slice(0, sampleOf(i).length - i.fillers[0].length).trim()
  const stem = cut(list[0])
  if (!stem || list.some(i => low(cut(i)) !== low(stem))) return null
  const tr = splitFrameTr(list.map(i => i.ru ?? '')) // перевод начала — у начала, перевод только продолжения — у ветки (целая фраза — intent.ru)
  return [{ ...item(`${stem}…`, '', list[0].icon ?? null, tr.stem), stem: true }, ...list.map((i, k) => ({ ...item(`… ${i.fillers[0]}`, '', null, tr.rest[k]), branch: true, full: sampleOf(i) }))]
}

/** Варианты хода: { lead: 'можно сказать' | 'начни так', items: [{ text, ru, icon? }] } или null (подсказывать нечего).
 *  parts — режим частей (dialogParts.js): ВСЕ ведущие дальше ответы хода целиком вместе с их другими формами intent.also (до трёх, в порядке автора), с картинкой ответа (intent.icon) и БЕЗ перевода (владелец 2026-12-09: после репетиции перевод — уже лишняя подпорка) */
export function nudgeOptions(turn, parts = false, lesson = null, model = false) { // model — образец показан (state.model): фраза хода целиком
  const phrase = model ? turnTarget(turn) : null
  if (phrase) return { lead: 'скажи так', items: [item(phrase, turn.intents?.find(i => i.ideal === phrase)?.ru ?? '')] }
  if (turn?.nudge) { const l = lineOf(turn.nudge); return { lead: 'подсказка', items: [item(l.text, l.ru ?? '')] } }
  const intents = turn?.intents ?? []
  if (parts) {
    const open = intents.filter(i => !i.retry && i.hint !== false)
    const frame = frameOptions(open)
    if (frame) { const yes = open.find(i => i.buy); return { lead: 'можно сказать', items: yes ? [...frame, { ...item(sampleOf(yes), '', null, yes.ru ?? ''), agree: true }] : frame } } // одна короткая подсказка согласия (владелец 2026-12-20): взять предложенное тоже можно
    const items = open.flatMap(i => [sampleOf(i), ...alsoOf(turn, i, open.length === 1 ? lesson : null)].map(t => item(t, '', i.icon ?? null, i.ru ?? ''))) // also — другие формы того же ответа (Hi / Hey): те же варианты, что ученик видел на репетиции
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

