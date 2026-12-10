// Когда на стойке появляется коробка с пиццей: только когда заказ сделан целиком (владелец 2026-12-10) — сцена дошла до прощания (ход с role 'close') или диалог закончен.
// Пока идут вопросы заказа (что, размер, вкус, десерт) — стойка без коробки. В диалоге без хода выбора пиццы (visual 'menu' / 'sizes' / 'halves') коробки нет вовсе.
const PIZZA_KINDS = ['halves', 'sizes', 'menu']

/** turns — dialog.turns, turnId — текущий ход, done — диалог закончен */
export function pizzaReady(turns, turnId, done = false) {
  const list = turns ?? []
  if (!list.some(t => PIZZA_KINDS.includes(t.visual?.kind))) return false
  if (done) return true
  const cur = list.find(t => t.id === turnId)
  return cur ? cur.role === 'close' : !!turnId // id нет среди ходов — это конец диалога ('end')
}
