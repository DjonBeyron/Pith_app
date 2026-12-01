// Запись финала-диалога в урок: меняем ТОЛЬКО script.pitDialog — ноды и настройки урока берём свежими с сервера (как saveWordCard / saveReviewCards
// в shared/lib/lessonsApi.js). dialog = null — убрать диалог (финал снова чат-урок). Пока единственный путь автора — админский блок
// «Голос → Финал-диалог»; редактор диалога на холсте (вкладка «Финал») — следующие этапы плана.
import { supabase } from '../../shared/api/supabase.js'
import { dbg } from '../../shared/lib/debug.js'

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
  dbg('[DB OK] pitDialog saved', lessonId)
}
