// Линтер места, собеседника, предмета и текстов финала (зовёт dialogLintMeta.js). Ошибки: неизвестные scene.place / npc / pickup, пустые формы имени или названия места,
// нет своего кружка-вступления, шаг «забрать заказ» при сцене без предмета. Чистые функции, без React.
import { PLACES, placeById } from '../places/placeRegistry.js'
import { NPCS, npcById } from '../npcs/npcRegistry.js'
import { PICKUPS, pickupById } from '../pickups/pickupRegistry.js'
import { migrateDialog } from '../data/migrateDialog.js'
import { pickupOf } from '../data/dialogNames.js'

const err = (path, text) => ({ level: 'error', path, text })
const ids = list => list.map(x => x.id).join(', ')

export function lintPlace(dialog) {
  const d = migrateDialog(dialog)
  const scene = d.scene
  if (!scene || typeof scene !== 'object') return [] // о пропавшей сцене говорит lintMeta
  const p = []
  for (const [field, byId, list, what] of [['place', placeById, PLACES, 'место'], ['npc', npcById, NPCS, 'собеседник']]) {
    if (!byId(scene[field])) p.push(err(`scene.${field}`, `неизвестное ${what === 'место' ? 'место' : 'имя собеседника'} «${scene[field] ?? ''}» — есть: ${ids(list)}`))
  }
  if (scene.pickup != null && !pickupById(scene.pickup)) p.push(err('scene.pickup', `неизвестный предмет «${scene.pickup}» — есть: ${ids(PICKUPS)}`))
  for (const [group, forms] of Object.entries(scene.names ?? {})) for (const [k, v] of Object.entries(forms ?? {})) {
    if (typeof v !== 'string' || !v.trim()) p.push(err(`scene.names.${group}.${k}`, 'пустая форма названия — впишите слово или уберите поле (возьмётся из реестра)'))
  }
  const hello = d.texts?.hello
  if (!(Array.isArray(d.intro) && d.intro.length) && !(Array.isArray(hello) && hello.filter(x => String(x ?? '').trim()).length >= 2)) p.push(err('texts.hello', 'нет своего вступления: впишите кружок Пита (texts.hello, минимум две реплики) или свой чат до сцены (intro) — иначе пойдёт общий текст'))
  if (pickupOf(d) === 'none' && scene.brief?.steps?.some(s => s.take)) p.push(err('scene.brief.steps', 'есть шаг «забрать заказ», а предмета в конце сцены нет — шаг не закроется'))
  return p
}
