// Когда на стойке появляется коробка с пиццей: в миг, когда Мия НАЧИНАЕТ говорить прощальную реплику («Here you go! See you soon!», «Only the pizza then!…»),
// не раньше (владелец 2026-12-23: «пицца должна падать, когда Мия говорит финальную реплику, а не раньше»). Ход диалога переключается на прощание уже тогда,
// когда Мия ещё произносит реакцию на прошлый ответ, поэтому одного номера хода мало — смотрим, какая реплика зазвучала (DialogMia onStart).
// Пиццу показываем только там, где её заказывают (в диалоге есть ход про пиццу — по опорам хода). «Ничего не купил» сверх просьбы — пицца всё равно есть («Only the pizza then»).
const PIZZA_KINDS = ['halves', 'sizes', 'menu']

/** line — зазвучавшая реплика Мии, turnId — текущий ход: это прощальный вопрос закрывающего хода? */
export function isFarewell(turns, turnId, line) {
  return line?.kind === 'ask' && (turns ?? []).find(t => t.id === turnId)?.role === 'close'
}

/** farewell — прощальная реплика уже зазвучала, done — диалог закончен (страховка: звук так и не пошёл) */
export function pizzaReady(turns, farewell, done = false) {
  if (!(turns ?? []).some(t => PIZZA_KINDS.includes(t.visual?.kind))) return false
  return !!farewell || done
}
