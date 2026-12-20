// Что ученик купил в сцене сверх просьбы Пита (владелец 2026-12-20: согласие на торт, колу, кофе принимается): ответы с пометкой buy среди принятых (s.got).
// → [{ key: 'cake', ru: 'торт' }] в порядке покупки, без повторов. Стойка рисует эти предметы (DialogBought.jsx), итог Пита их перечисляет.
export function boughtOf(dialog, got) {
  const by = new Map((dialog?.turns ?? []).flatMap(t => t.intents ?? []).filter(i => i.buy).map(i => [i.id, i]))
  const seen = new Set()
  return (got ?? []).map(id => by.get(id)).filter(i => i && !seen.has(i.buy) && seen.add(i.buy)).map(i => ({ key: i.buy, ru: i.buyRu ?? i.buy }))
}
