// Где лежит озвучка финала-диалога: настройки приложения (app_settings), ключ на диалог — карта «текст реплики → { url, duration, words, by }» (dialogVoice.js).
// Читает/пишет только админ-блок озвучки; игрок получает карту уже вшитой в диалог (dialog.voice, script.pitDialog).
// «Корзина» (`pit_dialog_voice_old_<id>`): адреса прежних файлов, которые заменила переозвучка. С сервера они удаляются НЕ сразу — карта вшита в урок, и ученики
// без доступа к свежей карте играют по вшитой; файлы стираются при записи диалога в урок (dialogApi.js), когда в записанной карте их уже нет.
import { getAppSetting, saveAppSetting } from '../../shared/api/appSettingsApi.js'

export const voiceKeyOf = dialog => `pit_dialog_voice_${dialog.id}`
export const trashKeyOf = dialog => `pit_dialog_voice_old_${dialog.id}`

/** Сохранённая озвучка диалога; нет доступа / ещё не озвучивали → пустая карта (не бросает) */
export async function loadDialogVoice(dialog, get = getAppSetting) {
  try { const v = await get(voiceKeyOf(dialog)); return v && typeof v === 'object' ? v : {} } catch { return {} }
}

/** Записать карту озвучки целиком */
export const saveDialogVoice = (dialog, map, save = saveAppSetting) => save(voiceKeyOf(dialog), map)

/** Корзина: адреса файлов «к удалению» (нет доступа / пусто → []) */
export async function loadVoiceTrash(dialog, get = getAppSetting) {
  try { const v = await get(trashKeyOf(dialog)); return Array.isArray(v) ? v.filter(u => typeof u === 'string' && u) : [] } catch { return [] }
}

/** Записать корзину целиком */
export const saveVoiceTrash = (dialog, urls, save = saveAppSetting) => save(trashKeyOf(dialog), [...new Set(urls)])

/** Дописать адреса в корзину без повторов → новый список */
export async function addToVoiceTrash(dialog, urls, { get = getAppSetting, save = saveAppSetting } = {}) {
  const cur = await loadVoiceTrash(dialog, get)
  const add = (urls ?? []).filter(u => typeof u === 'string' && u && !cur.includes(u))
  if (!add.length) return cur
  const next = [...cur, ...[...new Set(add)]]
  await saveVoiceTrash(dialog, next, save)
  return next
}
