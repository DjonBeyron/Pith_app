// Какие буквы «горят» на клавиатуре ответа текстом в сцене финала (владелец 2026-12-17): сумма букв всех подсказок хода, знаки препинания не в счёт
// (их и печатать не нужно — сверка ответа знаки не учитывает). Подсказок у хода нет — горят все буквы. Результат — «слово» для keyboardModel (typeWordKeys.js).
const ALL = 'abcdefghijklmnopqrstuvwxyz'

export function keyLetters(texts) {
  const set = new Set()
  for (const t of texts ?? []) for (const ch of String(t ?? '').toLowerCase()) if (/[a-zа-яё0-9]/.test(ch)) set.add(ch)
  return `${set.size ? [...set].sort().join('') : ALL} a` // « a» — пробел внутри «слова»: клавиша пробела нужна всегда
}
