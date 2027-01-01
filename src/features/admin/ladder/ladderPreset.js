import { addOwnRow } from './ladderOwn.js'
import { LADDER_LEVELS as CEFR, LADDER_MAX } from '../../pitrace/intro/introLadder.js'

// Готовый набор слов первой игры (кнопка «Взять готовый набор» в форме лесенки) — диагностическая лесенка «от простого к трудному»,
// не зависящая от модулей. Подбор: предметные существительные с одним очевидным переводом (ученику легко сказать его вслух, а
// распознаванию — отличить одно от другого), уровни — по словарю CEFR-J: по три слова на каждую ступень — «с нуля» (A0: самые простые слова уровня A1), A1, A2, B1 и B2 (правило игры: два из трёх верно — уровень взят).
// Это свои слова: после кнопки их надо озвучить («Озвучить всё, чего не хватает») и сохранить. Набор можно править как обычно.
export const LADDER_PRESET = [
  { word: 'hello', translation: 'привет', level: 'A0' }, // ступень «с нуля»: слова, которые знает почти каждый (CEFR-J: A1, самые частотные)
  { word: 'cat', translation: 'кошка', level: 'A0' },
  { word: 'dog', translation: 'собака', level: 'A0' },
  { word: 'water', translation: 'вода', level: 'A1' },
  { word: 'bridge', translation: 'мост', level: 'A1' },
  { word: 'window', translation: 'окно', level: 'A1' },
  { word: 'forest', translation: 'лес', level: 'A2' },
  { word: 'shadow', translation: 'тень', level: 'A2' },
  { word: 'mirror', translation: 'зеркало', level: 'A2' },
  { word: 'pillow', translation: 'подушка', level: 'B1' },
  { word: 'luggage', translation: 'багаж', level: 'B1' },
  { word: 'courage', translation: 'смелость', level: 'B1' },
  { word: 'drought', translation: 'засуха', level: 'B2' },
  { word: 'wheat', translation: 'пшеница', level: 'B2' },
  { word: 'ceiling', translation: 'потолок', level: 'B2' },
]

/** Строки формы из готового набора — тем же путём, что «+ Своё слово» */
export const presetRows = () => LADDER_PRESET.reduce((rows, d) => addOwnRow(rows, d), [])

export const PER_LEVEL = 3 // правило игры: два из трёх слов уровня верно — уровень взят; меньше трёх слов уровень оценивают грубо

/** Слов по уровням: { A1: n, … } */
export const levelCounts = rows => Object.fromEntries(CEFR.map(l => [l, rows.filter(r => r.level === l).length]))

/**
 * «Дополнить до 15 слов»: слова владельца остаются как есть, на уровни, где слов меньше трёх, добираются слова готового набора
 * (которых в лесенке ещё нет — ни слова, ни такого перевода), не больше LADDER_MAX всего; итог выстроен по ступеням «с нуля» → B2
 * (внутри уровня порядок прежний, добавленные — после своих). Нечего добавить — строки возвращаются без изменений.
 */
export function fillRows(rows) {
  let out = rows
  for (let want = 1; want <= PER_LEVEL; want++) { // сначала каждой ступени по слову, потом по два, по три: при нехватке места не останется пустой верхняя ступень
    for (const lvl of CEFR) {
      for (const d of LADDER_PRESET) {
        if (out.filter(r => r.level === lvl).length >= want || out.length >= LADDER_MAX) break
        if (d.level !== lvl || out.some(r => r.translation === d.translation)) continue
        out = addOwnRow(out, d)
      }
    }
  }
  if (out.length === rows.length) return rows
  return [...CEFR.flatMap(l => out.filter(r => r.level === l)), ...out.filter(r => !CEFR.includes(r.level))]
}

/** Сколько слов добавит «Дополнить» (0 — лесенка уже полная или добавить нечего) */
export const fillGain = rows => fillRows(rows).length - rows.length

/** Лесенка годна, но для точной оценки уровня коротка: слов меньше 15 и на какой-то ступени меньше трёх */
export const isShortLadder = words => words.length < LADDER_MAX && Object.values(levelCounts(words)).some(n => n < PER_LEVEL)
