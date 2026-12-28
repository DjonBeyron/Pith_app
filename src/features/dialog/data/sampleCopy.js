// «Это копия образца „Микафе“?» — один ответ для всех мест, где образцу положено особое: перенос старого формата (migrateDialog.js), плашка «вышла новая версия образца»,
// коробка пиццы по умолчанию, словарик-запас, предупреждения линтера. Копия = id образца И ходы образца. Чужой финал (свой id или свои ходы) особого не получает. Без React.
import { MIKAFE_ID } from '../engine/mikafeBrief.js'

/** Ходы образцов «Микафе» (три версии с одним id и второй визит) */
const SETS = [
  ['hello', 'order', 'size', 'taste', 'half', 'dessert', 'drink', 'salad', 'coffee', 'bye', 'bye-more'],
  ['order', 'size', 'taste', 'both', 'drink', 'dessert', 'why', 'bigbill', 'recall', 'bill'],
  ['hello', 'order', 'size', 'taste', 'both', 'dessert', 'why', 'bill'],
  ['drinks', 'both2', 'bigcake', 'bye'],
]
/** Ходы, которые есть только у «Микафе»: «hello / order / bye» бывают в любом кафе и образец не выдают */
const OWN = ['size', 'taste', 'half', 'both', 'dessert', 'salad', 'why', 'bigbill', 'recall', 'bye-more', 'drinks', 'both2', 'bigcake']

/** Ходы диалога — ходы образца: своих меньше половины и есть хотя бы один ход, характерный для «Микафе» (правки автора в копии это не ломают) */
export function hasSampleTurns(dialog) {
  const ids = (dialog?.turns ?? []).map(t => t?.id)
  return ids.some(id => OWN.includes(id)) && SETS.some(s => ids.filter(id => s.includes(id)).length * 2 >= ids.length)
}

/** Настоящая копия образца: его id и его ходы */
export const isSampleCopy = dialog => dialog?.id === MIKAFE_ID && hasSampleTurns(dialog)
