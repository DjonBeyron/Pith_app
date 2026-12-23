// Что показано в столбике подсказок (DialogVisual) и открыт ли перевод. Перевод открыт ТОЛЬКО до конца этого показа (владелец 2026-12-18: «не запоминать в следующих итерациях»):
// каждое новое появление подсказок — столбик был скрыт и показан снова, или сменился набор — начинается со свёрнутого перевода. Раньше «открыт» помнился по id набора и переживал скрытие.
export const EMPTY_HINTS = { id: '', cards: [], price: null, vis: false, trOn: false, round: '' }

/** Следующее состояние столбика по текущим входам (чистая функция; DialogVisual зовёт её при рендере) */
// trOn запоминает, был ли открыт перевод, пока столбик на экране (tr): уходящие пилюли доигрывают в том же виде (владелец 2026-12-21), а не схлопываются на ходу.
export function syncHints(keep, { visible, id, cards, price, round = '', tr }) {
  if (visible && cards.length && (keep.id !== id || !keep.vis)) return { id, cards, price, vis: true, trOn: false, round }
  if (keep.round !== round && keep.id) return { ...keep, round, trOn: !visible && keep.trOn, vis: keep.vis && !!visible } // новая попытка или реплика Мии при тех же подсказках: перевод свёрнут
  if (keep.vis !== !!visible && keep.id) return { ...keep, vis: !!visible }
  if (visible && tr !== undefined && keep.id && keep.trOn !== !!tr) return { ...keep, trOn: !!tr }
  return keep
}
