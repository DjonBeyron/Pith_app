// Финалы ДРУГИХ уроков — чтобы один финал не задел другой: (1) id финала должен быть свободен (по id хранятся озвучка, замечания, отметки ученика);
// (2) файл озвучки нельзя удалять с сервера, пока на него ссылается финал другого урока или карта озвучки другого id (копия финала делит файлы с оригиналом).
// Оба чтения БРОСАЮТ при сбое: вызывающий обязан в этом случае ничего не удалять и не считать id свободным. Пишет сюда никто — только чтение.
import { supabase } from '../../shared/api/supabase.js'
import { dbg } from '../../shared/lib/debug.js'
import { voiceKeyOf } from './dialogVoiceStore.js'

const urlsOf = map => Object.values(map && typeof map === 'object' ? map : {}).map(v => v?.url).filter(u => typeof u === 'string' && u)

/** Финалы-диалоги всех уроков, кроме lessonId: [{ lessonId, id, voice }] */
export async function loadOtherFinals(lessonId = null) {
  const { data, error } = await supabase.from('lessons').select('id, did:script->pitDialog->>id, voice:script->pitDialog->voice').not('script->pitDialog', 'is', null)
  if (error) { dbg('[DB ERROR] other finals', error.message); throw error }
  return (data ?? []).filter(r => r.id !== lessonId).map(r => ({ lessonId: r.id, id: r.did ?? null, voice: r.voice ?? {} }))
}

/** id, занятые финалами других уроков */
export const takenIdsOf = finals => [...new Set((finals ?? []).map(f => f.id).filter(Boolean))]

/** Карты озвучки из настроек приложения для всех id, кроме своего: { ключ настройки: карта } */
export async function loadOtherVoiceMaps(dialog) {
  const { data, error } = await supabase.from('app_settings').select('key, value').like('key', 'pit_dialog_voice_%')
  if (error) { dbg('[DB ERROR] other voice maps', error.message); throw error }
  const own = voiceKeyOf(dialog)
  return Object.fromEntries((data ?? []).filter(r => r.key !== own && !r.key.startsWith('pit_dialog_voice_old_')).map(r => [r.key, r.value]))
}

/** Адреса файлов озвучки, которые нужны НЕ этому финалу: вшитые в финалы других уроков и лежащие в картах других id. Сбой любого чтения — исключение */
export async function foreignVoiceUrls(dialog, lessonId, { finals = loadOtherFinals, maps = loadOtherVoiceMaps } = {}) {
  const [others, settings] = await Promise.all([finals(lessonId), maps(dialog)])
  return new Set([...others.flatMap(f => urlsOf(f.voice)), ...Object.values(settings).flatMap(urlsOf)])
}
