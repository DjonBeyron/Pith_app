// Первое сообщение Пита после кафе (владелец 2026-12-23): что ученик принёс — рад, если всё как просил, по-доброму грустит, если не то или есть лишнее. Только по фактам (выбор самой Мии — не слова ученика):
// got — принятые ответы сцены, покупки сверх просьбы — engine/dialogBought.js. Тексты — outro.wishDone / wishMissed; правила просьбы — dialog.wish: intents (какие ответы её исполняют)
// или подробный разбор заказа misses (что не так) + item (как назвать принесённое, подставляется в {заказ}; чего не хватило — в {что}).
// Без родовых форм к ученику. Чистая функция; '' — сказать нечего.
import { boughtOf } from '../engine/dialogBought.js'
import { migrateDialog } from '../data/migrateDialog.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { turnLabel } from './dialogStats.js'

const list = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} и ${items.at(-1)}`)
const hit = (ids, got) => (ids ?? []).some(id => got.includes(id))
const fill = (text, vars) => String(text ?? '').replace(/\{([^{}]+)\}/g, (m, name) => (name in vars ? vars[name] : m))

/** Чего в заказе не так: из каждой группы — первый подходящий случай (пустой список — всё так) */
const missesOf = (groups, got) => (groups ?? []).map(g => (hit(g.unless, got) ? null : g.cases?.find(c => got.includes(c.got))?.text)).filter(Boolean)
const itemOf = (item, got) => {
  const pick = parts => (parts ?? []).filter(p => hit(p.got, got)).map(p => p.text).join('')
  return item ? `${pick(item.before)}${item.name}${pick(item.after)}` : ''
}

/** Что из просьбы Пита осталось невыполненным потому, что это выбрала Мия (summary.chosen), а не сказал ученик: названия шагов просьбы; нет шагов — подпись хода */
function chosenByMia(dialog, chosen, got) {
  if (!chosen.length) return []
  const steps = briefSteps(dialog, got, null, true, true)
  if (steps) {
    const rows = dialog.scene.brief.steps
    return rows.filter((row, i) => !steps[i].done && chosen.some(id => row.got?.includes(id) || row.fail?.includes(id) || (!!row.turn && id.startsWith(`${row.turn}-`)))).map(row => row.ru)
  }
  const wish = dialog?.wish?.intents ?? []
  if (got.some(id => wish.includes(id))) return []
  return (dialog?.turns ?? []).filter(t => (t.intents ?? []).some(i => chosen.includes(i.id) && wish.includes(i.id))).map(t => turnLabel(dialog, t.id))
}

/** @param {{ got?: string[], chosen?: string[] }} summary @param {object} dialog @param {{ done: string, missed: string, chosen?: string }} texts — тексты просьбы (outro.wishDone / wishMissed / wishChosen) */
export function orderText(summary, dialog, texts = {}) {
  const d = migrateDialog(dialog)
  const got = summary?.got ?? []
  const extras = boughtOf(d, got).map(x => x.ru)
  const more = extras.length ? `А ${list(extras)} — это уже сверх моей просьбы. Ну ладно, зато согласие прозвучало на английском` : ''
  const wish = d?.wish
  const byMia = chosenByMia(d, summary?.chosen ?? [], got)
  const said = byMia.length ? fill(texts.chosen, { что: list(byMia.map(x => `«${x}»`)) }) : ''
  if (wish?.misses || wish?.item) {
    const misses = missesOf(wish.misses, got)
    const vars = { заказ: itemOf(wish.item, got), что: list(misses) }
    if (misses.length) return [fill(texts.missed, vars), said, more].filter(Boolean).join(' ')
    if (said) return [said, more].filter(Boolean).join(' ') // хвалить «всё как я просил» нечестно: часть решила Мия
    return extras.length ? [fill(wish.doneExtra || texts.done, vars), more].filter(Boolean).join(' ') : fill(texts.done, vars)
  }
  if (said) return [said, more].filter(Boolean).join(' ')
  const own = wish?.intents?.length ? (hit(wish.intents, got) ? texts.done : texts.missed) : ''
  return [own, more].filter(Boolean).join('. ')
}
