import { addOwnRow } from './ladderOwn.js'

// Готовый набор слов первой игры (кнопка «Взять готовый набор» в форме лесенки) — диагностическая лесенка «от простого к трудному»,
// не зависящая от модулей. Подбор: предметные существительные с одним очевидным переводом (ученику легко сказать его вслух, а
// распознаванию — отличить одно от другого), уровни — по словарю CEFR-J: по два слова A1 и A2, три B1 и одно B2.
// Это свои слова: после кнопки их надо озвучить («Озвучить всё, чего не хватает») и сохранить. Набор можно править как обычно.
export const LADDER_PRESET = [
  { word: 'water', translation: 'вода', level: 'A1' },
  { word: 'bridge', translation: 'мост', level: 'A1' },
  { word: 'forest', translation: 'лес', level: 'A2' },
  { word: 'shadow', translation: 'тень', level: 'A2' },
  { word: 'pillow', translation: 'подушка', level: 'B1' },
  { word: 'luggage', translation: 'багаж', level: 'B1' },
  { word: 'courage', translation: 'смелость', level: 'B1' },
  { word: 'drought', translation: 'засуха', level: 'B2' },
]

/** Строки формы из готового набора — тем же путём, что «+ Своё слово» */
export const presetRows = () => LADDER_PRESET.reduce((rows, d) => addOwnRow(rows, d), [])
