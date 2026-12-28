// Реестр мест сцены финала (scene.place). Новое место = файл-описание рядом + строка здесь (+ вид в placeViews.jsx). Без React: читает линтер в node.
import cafe from './cafe.js'

export const PLACES = [cafe]
export const placeById = id => PLACES.find(p => p.id === id) ?? null
