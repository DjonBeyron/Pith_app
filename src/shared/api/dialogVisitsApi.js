import { supabase } from './supabase.js'
import { viewSession } from './viewSession.js'
import { dbg } from '../lib/debug.js'

// Визиты в сцену финала модуля (миграция 20261203110000_dialog_visits.sql): 1 — финал, 2 и 3 — повторные (features/dialog/revisit/).
// Гость и ещё не применённая миграция — пустой список / { ok: false }: повторных визитов просто нет, финал от этого не ломается.
const isGuest = async () => { try { return !(await viewSession())?.user } catch { return true } }

/** Свои визиты: [{ module_id, visit, help, lights, done_at }] */
export async function listDialogVisits() {
  if (await isGuest()) return []
  const { data, error } = await supabase.from('dialog_visits').select('module_id, visit, help, lights, done_at')
  if (error) { dbg('[DIALOG] dialog_visits:', error.message); return [] }
  return data ?? []
}

/**
 * Записать визит: → { ok, new, xp, moved } | { ok: false, reason }. words — слова целевой фразы: при глубокой помощи (help ≥ 2) сервер вернёт их на повторение завтра
 * (миграция 20261203120000_dialog_visit_memory_push.sql). Пока миграция не применена, на сервере функция без p_words — тогда повторяем вызов без слов.
 */
export async function markDialogVisit({ moduleId, visit, help = null, lights = 0, words = null }) {
  if (!moduleId || await isGuest()) return { ok: false, reason: 'guest' }
  const base = { p_module_id: moduleId, p_visit: visit, p_help: help, p_lights: lights }
  let { data, error } = await supabase.rpc('dialog_visit_done', words?.length ? { ...base, p_words: words } : base)
  if (error && words?.length) ({ data, error } = await supabase.rpc('dialog_visit_done', base))
  if (error) { dbg('[DIALOG] dialog_visit_done:', error.message); return { ok: false, reason: 'net' } }
  return data ?? { ok: false, reason: 'net' }
}
