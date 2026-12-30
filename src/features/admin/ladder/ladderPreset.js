import { addOwnRow } from './ladderOwn.js'

// Готовый набор слов первой игры (кнопка «Взять готовый набор» в форме лесенки) — диагностическая лесенка «от простого к трудному»,
// не зависящая от модулей. Подбор: предметные существительные с одним очевидным переводом (ученику легко сказать его вслух, а
// распознаванию — отличить одно от другого), уровни — по словарю CEFR-J: по три слова на каждый уровень A1, A2, B1 и B2 (правило игры: два из трёх верно — уровень взят).
// Это свои слова: после кнопки их надо озвучить («Озвучить всё, чего не хватает») и сохранить. Набор можно править как обычно.
export const LADDER_PRESET = [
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
