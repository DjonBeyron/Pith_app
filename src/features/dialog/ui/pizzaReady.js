// Когда на стойке появляется коробка с пиццей: пицца «готова», когда ученик ответил на последний ход выбора пиццы — ход с картинкой-«половинками» (visual.kind 'halves': вкус, «Микафе» — ход taste);
// нет такого хода — на последний ход выбора пиццы (меню или размер). То есть коробка появляется, когда режиссёр перешёл на следующий за ним ход (десерт) или диалог закончен; на пустой сцене и раньше — нет.
const PIZZA_KINDS = ['halves', 'sizes', 'menu']

/** turns — dialog.turns, turnId — текущий ход, done — диалог закончен */
export function pizzaReady(turns, turnId, done = false) {
  const list = turns ?? []
  const last = PIZZA_KINDS.map(k => list.findLastIndex(t => t.visual?.kind === k)).find(i => i >= 0)
  if (last === undefined) return false
  if (done) return true
  const at = list.findIndex(t => t.id === turnId)
  return at < 0 ? !!turnId : at > last // id нет среди ходов — это конец диалога ('end')
}
