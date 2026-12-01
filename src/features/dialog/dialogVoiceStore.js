// Где лежит озвучка финала-диалога: настройки приложения (app_settings), ключ на диалог — карта «текст реплики → { url, duration, words }» (dialogVoice.js).
// Читает/пишет только админ-блок озвучки; игрок получает карту уже вшитой в диалог (dialog.voice, script.pitDialog).
import { getAppSetting, saveAppSetting } from '../../shared/api/appSettingsApi.js'

export const voiceKeyOf = dialog => `pit_dialog_voice_${dialog.id}`

/** Сохранённая озвучка диалога; нет доступа / ещё не озвучивали → пустая карта (не бросает) */
export async function loadDialogVoice(dialog, get = getAppSetting) {
  try { const v = await get(voiceKeyOf(dialog)); return v && typeof v === 'object' ? v : {} } catch { return {} }
}

/** Записать карту озвучки целиком */
export const saveDialogVoice = (dialog, map, save = saveAppSetting) => save(voiceKeyOf(dialog), map)
