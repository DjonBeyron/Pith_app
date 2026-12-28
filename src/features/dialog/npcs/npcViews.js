// Сцена персонажа для записи реестра собеседников: (реплика) → сцена v2. Неизвестный id — Мия.
import { miaScene } from '../ui/miaScene.js'
import { pitNpcScene } from './pitNpcScene.js'

const SCENES = { mia: miaScene, pit: pitNpcScene }
export const npcSceneOf = id => SCENES[id] ?? miaScene
