// Названия места и собеседника и общие тексты финала из его данных. Порядок: своё поле автора (scene.names) → запись реестра → нейтральный запасной вариант. Чистые функции, без React.
import { npcById } from '../npcs/npcRegistry.js'
import { placeById } from '../places/placeRegistry.js'
import { migrateDialog } from './migrateDialog.js'

const NO_NPC = { name: 'собеседник', to: 'к собеседнику', dat: 'собеседнику', acc: 'собеседника', gen: 'собеседника', with: 'с собеседником', pron: 'ему', end: '' }
const NO_PLACE = { title: 'сценка', to: 'в сценку', at: 'на месте', acc: 'сценку', sign: '' }
export const PICKUP_KINDS = ['halves', 'sizes', 'menu'] // ходы «про еду»: у финала без scene.pickup предмет в конце есть, только если они есть

export const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1)
const filled = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => typeof v === 'string' && v.trim()))
export const coachId = d => d?.scene?.coach ?? 'pit'

/** Формы имени собеседника. chat — текст пишет Пит: если собеседник он сам, берутся формы «я / ко мне»; self — признак этого */
export function npcNames(dialog, { chat = false } = {}) {
  const d = migrateDialog(dialog)
  const npc = npcById(d?.scene?.npc)
  const self = chat && !!npc?.self && npc.id === coachId(d)
  return { ...NO_NPC, ...(self ? npc.self : npc?.forms), ...(self ? {} : filled(d?.scene?.names?.npc)), self }
}
/** Формы названия места */
export function placeNames(dialog) {
  const d = migrateDialog(dialog)
  return { ...NO_PLACE, ...placeById(d?.scene?.place)?.forms, ...filled(d?.scene?.names?.place) }
}
/** Название места для кнопок и экрана перехода: своё (scene.names.place.title) → название финала → место */
export const placeTitle = dialog => dialog?.scene?.names?.place?.title || dialog?.title || placeNames(dialog).title

/** Свой текст финала (dialog.texts[key]) или запасной */
export function textOf(dialog, key, fallback) {
  const own = migrateDialog(dialog)?.texts?.[key]
  return typeof own === 'string' && own.trim() ? own : fallback
}

/** Предмет в конце сцены: scene.pickup, а без него — по опорам ходов */
export const pickupOf = dialog => migrateDialog(dialog)?.scene?.pickup ?? ((dialog?.turns ?? []).some(t => PICKUP_KINDS.includes(t.visual?.kind)) ? 'pizzaBox' : 'none')

/** Подписи выбора вокруг репетиции */
export function lessonText(dialog) {
  const npc = npcNames(dialog, { chat: true }), place = placeNames(dialog)
  const go = npcNames(dialog).to
  return {
    pickLesson: 'Порепетировать',
    pickCafe: `Сразу ${place.to}`,
    resumeLesson: 'Продолжить репетицию',
    resumeCafe: `${cap(go)} ${place.to}`,
    paused: `репетиция на паузе. можно продолжить репетицию или сразу пойти ${npc.to}`,
  }
}
