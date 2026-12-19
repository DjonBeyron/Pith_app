// Просьба Пита по шагам (владелец 2026-12-19): scene.brief.steps — мини-список дел с причинами Пита («торт не бери: я не ем сахар»), которые подталкивают сказать слова фразы модуля.
// Шаг { ru, got?: [id ответов], turn?: 'ход' (любой принятый ответ хода-предложения: id начинается с «ход-»), reach?: 'ход' (сцена дошла до этого хода — шаг закрыт, даже если его ход пропущен) }.
// got — принятые ответы сцены (состояние режиссёра s.got), turnId — текущий ход, over — сцена закончена. Вернёт [{ ru, done }] или null, если шагов у просьбы нет.
export function briefSteps(dialog, got, turnId, over = false) {
  const steps = dialog?.scene?.brief?.steps
  if (!steps?.length) return null
  const ids = got ?? []
  return steps.map(s => ({ ru: s.ru, done: ids.some(id => s.got?.includes(id) || (!!s.turn && String(id).startsWith(`${s.turn}-`))) || (!!s.reach && (over || turnId === s.reach)) }))
}
