// Просьба Пита по шагам (владелец 2026-12-19): scene.brief.steps — мини-список дел с причинами Пита («торт не бери: я не ем сахар»), которые подталкивают сказать слова фразы модуля.
// Шаг { ru, got?: [id ответов], turn?: 'ход' (любой принятый ответ хода-предложения: id начинается с «ход-»), reach?: 'ход' (сцена дошла до этого хода — шаг закрыт, даже если его ход пропущен) }.
// fail?: [id ответов] — после такого ответа шаг уже не выполнить (failed). got — принятые ответы сцены (состояние режиссёра s.got), turnId — текущий ход, over — сцена закончена, taken — пицца забрана (шаг take: true). Вернёт [{ ru, done }] или null, если шагов у просьбы нет.
import { MIKAFE_ID, BRIEF_STEPS } from './mikafeBrief.js'

export function briefSteps(dialog, got, turnId, over = false, taken = false) {
  const steps = dialog?.id === MIKAFE_ID && dialog?.scene?.brief?.steps?.length ? BRIEF_STEPS : dialog?.scene?.brief?.steps // «Микафе»: список всегда из кода — сохранённая копия финала могла унести прежний
  if (!steps?.length) return null
  const ids = got ?? []
  return steps.map(s => stepStatus(s, ids, turnId, over, taken))
}
// Статус шага: done — выполнен, failed — уже не выполнить (принят ответ из s.fail: «маленькая» вместо большой), иначе открыт. Выполненный провалом не считается. Источник один для окна Пита и проверок.
export function stepStatus(s, ids, turnId, over = false, taken = false) {
  const done = !!(
    ids.some(id => s.got?.includes(id) || (!!s.turn && String(id).startsWith(`${s.turn}-`))) || (!!s.reach && (over || turnId === s.reach)) || (!!s.take && taken))
  const failed = !done && ids.some(id => s.fail?.includes(id))
  return { ru: s.ru, done, failed }
}
// Что анимировать в этот раз (владелец 2026-12-26): только отметки, полученные ПРЯМО СЕЙЧАС. Строки «0/1» по шагам до и после ответа → номера новых галочек и новых крестиков;
// крестик, поставленный раньше «под капотом», при следующем показе списка просто стоит — зачёркивание не «догоняется»
const turnedOn = (was, now) => [...now].map((c, k) => (c === '1' && was[k] !== '1' ? k : -1)).filter(k => k >= 0)
export const freshMarks = (wasDone, done, wasFail, fail) => ({ fresh: new Set(turnedOn(wasDone, done)), failFresh: new Set(turnedOn(wasFail, fail)) })
