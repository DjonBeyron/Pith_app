// Первое сообщение Пита после кафе (владелец 2026-12-23): что ученик принёс — рад, если всё как просил, по-доброму грустит, если не то или есть лишнее. Только по фактам:
// got — принятые ответы сцены (размер, начинки), покупки сверх просьбы — engine/dialogBought.js. У другого диалога — по его просьбе (dialog.wish → outro.wishDone / wishMissed) и покупкам.
// Без родовых форм к ученику. Чистая функция; '' — сказать нечего.
import { boughtOf } from '../engine/dialogBought.js'
import { MIKAFE_ID } from '../engine/mikafeBrief.js'

const TWO = ['both', 'both-too', 'half-yes']

const list = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} и ${items.at(-1)}`)

/** Пицца «Микафе»: чего в заказе не так, как просил Пит (пустой список — всё так) */
function pizzaMisses(got) {
  const out = []
  if (got.includes('small')) out.push('пицца маленькая, а я хотел большую')
  if (!got.some(id => TWO.includes(id))) {
    const one = got.includes('cheese') ? 'только сыр' : got.includes('pepperoni') ? 'только пепперони' : got.includes('half-no') ? 'одна начинка' : null
    if (one) out.push(`в ней ${one}, а я мечтал о двух начинках`)
  }
  return out
}

/** @param {{ got?: string[] }} summary @param {object} dialog @param {{ done: string, missed: string }} wish — тексты просьбы другого диалога */
export function orderText(summary, dialog, wish = {}) {
  const got = summary?.got ?? []
  const extras = boughtOf(dialog, got).map(x => x.ru)
  const more = extras.length ? `А ${list(extras)} — это уже сверх моей просьбы. Ну ладно, зато согласие прозвучало на английском` : ''
  if (dialog?.id === MIKAFE_ID) {
    const misses = pizzaMisses(got)
    if (misses.length) return [`Спасибо за пиццу 🍕 Только ${list(misses)}, эх.`, more].filter(Boolean).join(' ')
    const size = got.includes('large') ? 'большая ' : ''
    const two = got.some(id => TWO.includes(id)) ? ' с двумя начинками' : ''
    return extras.length ? `Спасибо, ${size}пицца${two} на месте 🍕 ${more}` : `Ура, ${size}пицца${two}, всё как я просил! Спасибо тебе 🍕`
  }
  const ids = dialog?.wish?.intents
  const own = ids?.length ? (ids.some(id => got.includes(id)) ? wish.done : wish.missed) : ''
  return [own, more].filter(Boolean).join('. ')
}
