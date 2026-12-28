// Имена картинок вариантов и виды картинок хода — списком без React, чтобы линтер финала (dialogLintMeta.js) и шлюз scripts/final-gate.mjs работали в node.
// Сами фигуры — ui/dialogIcons.js (таблица ICONS); совпадение списков сторожит dialogIconNames.test.js: добавил картинку там — добавь имя здесь.
export const ICON_NAMES = ['pizza', 'small', 'large', 'cheese', 'pepperoni', 'halves', 'half and half', 'cola', 'juice', 'tea', 'coffee', 'drink', 'cake', 'dessert', 'ice cream', 'salad', 'save money', 'eat healthy']

/** Виды картинки хода (turn.visual.kind): по ним сцена понимает, что на стойке (ui/pizzaReady.js: halves / sizes / menu — пицца) */
export const VISUAL_KINDS = ['menu', 'sizes', 'halves', 'cups', 'cake', 'bill', 'reasons']

export const isKnownIcon = id => ICON_NAMES.includes(String(id ?? '').trim().toLowerCase())
