// Что показано в столбике подсказок (DialogVisual) и открыт ли перевод. Перевод открыт ТОЛЬКО до конца этого показа (владелец 2026-12-18: «не запоминать в следующих итерациях»):
// каждое новое появление подсказок — столбик был скрыт и показан снова, или сменился набор — начинается со свёрнутого перевода. Раньше «открыт» помнился по id набора и переживал скрытие.
export const EMPTY_HINTS = { id: '', cards: [], price: null, vis: false, trOn: false, round: '' }

/** Следующее состояние столбика по текущим входам (чистая функция; DialogVisual зовёт её при рендере) */
export function syncHints(keep, { visible, id, cards, price, round = '' }) {
  if (visible && cards.length && (keep.id !== id || !keep.vis)) return { id, cards, price, vis: true, trOn: false, round }
  if (keep.round !== round && keep.id) return { ...keep, round, trOn: false, vis: keep.vis && !!visible } // новая попытка или реплика Мии при тех же подсказках: перевод свёрнут
  if (keep.vis !== !!visible && keep.id) return { ...keep, vis: !!visible }
  return keep
}
