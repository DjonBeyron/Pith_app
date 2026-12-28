// Пит за стойкой: та же одиночная сцена, что у Мии (ui/miaScene.js), но с персонажем Пита (scene/v2/scenePit.js, скин kit). Рот — по огибающей файла, как у Мии.
import { PIT } from '../../scene/v2/scenePit.js'
import { miaScene } from '../ui/miaScene.js'

export function pitNpcScene(line) {
  const scene = miaScene(line)
  return { ...scene, id: 'dlg-pit-npc', title: 'Пит', characters: { a: { ...scene.characters.a, ...PIT, palette: { ...PIT.palette }, voice: { ...PIT.voice }, skin: 'kit', apron: false, pupilReaction: true, extraFace: true } } }
}
