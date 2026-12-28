// Первое сообщение Пита после кафе (владелец 2026-12-23): что ученик принёс — рад, если всё как просил, по-доброму грустит, если не то или есть лишнее. Только по фактам:
// got — принятые ответы сцены, покупки сверх просьбы — engine/dialogBought.js. Тексты — outro.wishDone / wishMissed; правила просьбы — dialog.wish: intents (какие ответы её исполняют)
// или подробный разбор заказа misses (что не так) + item (как назвать принесённое, подставляется в {заказ}; чего не хватило — в {что}).
// Без родовых форм к ученику. Чистая функция; '' — сказать нечего.
import { boughtOf } from '../engine/dialogBought.js'
import { migrateDialog } from '../data/migrateDialog.js'

const list = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} и ${items.at(-1)}`)
const hit = (ids, got) => (ids ?? []).some(id => got.includes(id))
const fill = (text, vars) => String(text ?? '').replace(/\{([^{}]+)\}/g, (m, name) => (name in vars ? vars[name] : m))

/** Чего в заказе не так: из каждой группы — первый подходящий случай (пустой список — всё так) */
const missesOf = (groups, got) => (groups ?? []).map(g => (hit(g.unless, got) ? null : g.cases?.find(c => got.includes(c.got))?.text)).filter(Boolean)
const itemOf = (item, got) => {
  const pick = parts => (parts ?? []).filter(p => hit(p.got, got)).map(p => p.text).join('')
  return item ? `${pick(item.before)}${item.name}${pick(item.after)}` : ''
}

/** @param {{ got?: string[] }} summary @param {object} dialog @param {{ done: string, missed: string }} texts — тексты просьбы (outro.wishDone / wishMissed) */
export function orderText(summary, dialog, texts = {}) {
  const d = migrateDialog(dialog)
  const got = summary?.got ?? []
  const extras = boughtOf(d, got).map(x => x.ru)
  const more = extras.length ? `А ${list(extras)} — это уже сверх моей просьбы. Ну ладно, зато согласие прозвучало на английском` : ''
  const wish = d?.wish
  if (wish?.misses || wish?.item) {
    const misses = missesOf(wish.misses, got)
    const vars = { заказ: itemOf(wish.item, got), что: list(misses) }
    if (misses.length) return [fill(texts.missed, vars), more].filter(Boolean).join(' ')
    return extras.length ? [fill(wish.doneExtra || texts.done, vars), more].filter(Boolean).join(' ') : fill(texts.done, vars)
  }
  const own = wish?.intents?.length ? (hit(wish.intents, got) ? texts.done : texts.missed) : ''
  return [own, more].filter(Boolean).join('. ')
}
