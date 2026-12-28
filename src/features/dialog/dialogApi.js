// Запись финала-диалога в урок: меняем ТОЛЬКО script.pitDialog — ноды и настройки урока берём свежими с сервера (как saveWordCard / saveReviewCards
// в shared/lib/lessonsApi.js). dialog = null — убрать диалог (финал снова чат-урок). Пишет вкладка «Финал» канваса (finalTab/) и админский блок «Голос → Финал-диалог».
// После записи диалог ПЕРЕЧИТЫВАЕТСЯ с сервера и сверяется с отправленным (как «Сохранено и проверено» у обычного урока): не совпало — ошибка, а не тихий «успех».
import { supabase } from '../../shared/api/supabase.js'
import { dbg } from '../../shared/lib/debug.js'
import { purgeVoiceTrash } from './dialogVoiceTrash.js'

/** Отпечаток диалога: JSON с ключами по алфавиту (сервер хранит jsonb и порядок ключей не бережёт) */
export const dialogPrint = d => (d ? JSON.stringify(d, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v)) : '')

/** Диалог финала, как он лежит на сервере сейчас (null — диалога нет) */
export async function readPitDialog(lessonId) {
  const { data, error } = await supabase.from('lessons').select('pd:script->pitDialog').eq('id', lessonId).maybeSingle()
  if (error) { dbg('[DB ERROR] pitDialog check', error.message); throw error }
  return data?.pd ?? null
}

export async function savePitDialog(lessonId, dialog) {
  dbg('[DB WRITE] lesson pitDialog', lessonId, dialog ? `${dialog.turns?.length ?? 0} turns` : 'убрать')
  const { data: cur, error: readErr } = await supabase.from('lessons').select('script').eq('id', lessonId).maybeSingle()
  if (readErr) { dbg('[DB ERROR] pitDialog read', readErr.message); throw readErr }
  if (!cur) throw new Error('Урок не найден или недоступен')
  const { pitDialog: _old, ...rest } = cur.script ?? { nodes: [] }
  const script = dialog ? { ...rest, pitDialog: dialog } : rest
  const { data, error } = await supabase.from('lessons').update({ script }).eq('id', lessonId).select('id')
  if (error) { dbg('[DB ERROR] pitDialog save', error.message); throw error }
  if (!data?.length) throw new Error('Сохранение не применилось: сервер не подтвердил запись (0 строк изменено)')
  const back = await readPitDialog(lessonId)
  if (dialogPrint(back) !== dialogPrint(dialog)) { dbg('[DB WARN] pitDialog verify mismatch', lessonId); throw new Error('Записал, но сервер вернул другое — запись не подтвердилась, попробуйте ещё раз') }
  dbg('[DB OK] pitDialog saved and verified', lessonId)
  if (dialog) await purgeVoiceTrash(dialog, { lessonId }) // чужие файлы (финалы других уроков) не трогаются; запись подтверждена: прежние файлы озвучки, которых нет в записанной карте, удаляем с сервера (не бросает)
}
