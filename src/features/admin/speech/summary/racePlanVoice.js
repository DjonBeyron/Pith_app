// Счёт озвучки «плана игры» из таблицы Пита (фразы целиком, смыслы и ситуации фраз, переводы слов плана) — для сводки «Что не озвучено». План собирает стенд
// вкладки «Голос» (RaceBlock), поэтому число знает только таблица: она кладёт его сюда, а сводка и счётчик вкладки читают. Пока вкладку
// «Голос» в этой сессии не открывали, числа нет — раздел в сводку не входит (а не показывается нулём).
let state = null // { total, done } | null
const listeners = new Set()

export const getRacePlanVoice = () => state
/** Таблица сообщает счёт; то же число второй раз никого не будит */
export function setRacePlanVoice(next) {
  if (next && state && next.total === state.total && next.done === state.done) return
  if (!next && !state) return
  state = next ? { total: next.total, done: next.done } : null
  listeners.forEach(fn => fn())
}
export function onRacePlanVoice(fn) { listeners.add(fn); return () => listeners.delete(fn) }
