// Правка места, собеседника, предмета, форм названий и текстов финала из панели «Сцена» (FinalPlaceForm.jsx). Каждая функция возвращает НОВЫЙ диалог; пустое значение убирает поле
// (тогда действует реестр или общий текст). Чистые функции, без React.
import { migrateDialog } from '../data/migrateDialog.js'

const clone = x => JSON.parse(JSON.stringify(migrateDialog(x))) // копию старого формата сначала переносим: иначе появившееся поле texts отключило бы перенос
const filled = v => !!String(v ?? '').trim()

/** scene.place / scene.npc / scene.pickup */
export function setScene(dialog, key, value) {
  const d = clone(dialog)
  d.scene = { ...(d.scene ?? {}) }
  if (filled(value)) d.scene[key] = value; else delete d.scene[key]
  return d
}

/** scene.names.<group>.<key> — своя форма названия (group: 'npc' | 'place') */
export function setName(dialog, group, key, value) {
  const d = clone(dialog)
  const names = { ...(d.scene?.names ?? {}), [group]: { ...(d.scene?.names?.[group] ?? {}) } }
  if (filled(value)) names[group][key] = value; else delete names[group][key]
  if (!Object.keys(names[group]).length) delete names[group]
  d.scene = { ...(d.scene ?? {}) }
  if (Object.keys(names).length) d.scene.names = names; else delete d.scene.names
  return d
}

/** dialog.texts.<key>. hello — кружок-вступление, по реплике на строку. Пустой объект texts остаётся: он отличает новый формат от старой копии (data/migrateDialog.js) */
export function setText(dialog, key, value) {
  const d = clone(dialog)
  d.texts = { ...(d.texts ?? {}) }
  const v = key === 'hello' ? String(value ?? '').split('\n').map(x => x.trim()).filter(Boolean) : String(value ?? '')
  if (key === 'hello' ? v.length : filled(v)) d.texts[key] = v; else delete d.texts[key]
  return d
}
