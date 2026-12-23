import { useState } from 'react'

// Уходящее облачко Мии (владелец 2026-12-21: «уходящее облако берёт другое состояние облака»): сдуваться должна ТА реплика, что стояла на экране, — не предпоследняя из журнала
// (ответ часто приходит двумя репликами разом, «Good choice!» + вопрос: предпоследней в журнале оказывалась новая реакция, и сдувалась она, а не висевший вопрос).

/** Чистый шаг: пришла реплика Мии (key растёт на каждую) → { key, line, prev } — prev то, что было на экране до неё. Тот же key — состояние не меняется */
export const stepLine = (keep, key, line) => (keep.key === key ? keep : { key, line, prev: keep.line })

/** Перевод этого облачка открыт? trAt — «попытка-ключ реплики» из экрана (открыт кнопкой на этой реплике). Смена попытки облачко не сворачивает: оно уходит тем же, каким стояло */
export const bubbleTr = (trAt, key) => trAt.endsWith(`-${key}`)

/** Всё для двух облачков: { tr — перевод у нынешнего, ghost — уходящее { text, ru, trOn } | null } */
export function useLeavingLine(key, line, trAt) {
  const [keep, setKeep] = useState(() => ({ key, line, prev: null }))
  const next = stepLine(keep, key, line)
  if (next !== keep) setKeep(next)
  const prev = next.prev
  return { tr: bubbleTr(trAt, key), ghost: prev?.text ? { text: prev.text, ru: prev.ru ?? '', trOn: bubbleTr(trAt, key - 1) } : null }
}
