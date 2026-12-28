// Реестр собеседников сцены финала (scene.npc). Новый персонаж = файл-описание рядом + строка здесь (+ сцена в npcViews.js). Без React: читает линтер в node.
import mia from './mia.js'
import pit from './pit.js'

export const NPCS = [mia, pit]
export const npcById = id => NPCS.find(n => n.id === id) ?? null
