// Какие буквы «горят» на клавиатуре ответа текстом в сцене финала (владелец 2026-12-17): сумма букв всех подсказок хода, знаки препинания не в счёт
// (их и печатать не нужно — сверка ответа знаки не учитывает). Подсказок у хода нет или все они — только начало фразы («I'm trying to…», «___»: остаток ученик вспоминает сам) — горят все буквы, иначе ответ не набрать. Результат — «слово» для keyboardModel (typeWordKeys.js).
const ALL = 'abcdefghijklmnopqrstuvwxyz'

export function keyLetters(texts) {
  const set = new Set()
  const list = (texts ?? []).map(t => String(t ?? ''))
  if (list.some(t => !/…|___/.test(t))) for (const t of list) for (const ch of t.toLowerCase()) if (/[a-zа-яё0-9]/.test(ch)) set.add(ch)
  return `${set.size ? [...set].sort().join('') : ALL} a` // « a» — пробел внутри «слова»: клавиша пробела нужна всегда
}
