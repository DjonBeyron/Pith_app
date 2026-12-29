import { supabase } from './supabase.js'
import { viewSession } from './viewSession.js'
import { dbg } from '../lib/debug.js'
import { notifyMemoryChanged } from '../lib/memoryChangedEvent.js'

// Этап игры «Встряхнём память» → память слов, XP и серия одним запросом (миграция 20261202100000_memory_game_stage.sql).
// items: [{ word, outcome: 'good' | 'hard' | 'again', events }] — слова этапа; gameId — ключ игры (повтор того же этапа сервер не пишет второй раз).
// → { ok, xp, xp_today, xp_cap, extra_today, extra_cap, written, skipped, streak, items, repeat? } | { ok: false, reason }
// reason 'guest' — гость (XP и серия серверные), 'no_rpc' — миграция ещё не применена, 'rpc' — ошибка сервера: вызывающий пишет слова по-старому (raceStageWrite.js);
// 'net' — запрос не дошёл: игра откладывает этап в очередь (gameStageQueue.js)
export async function sendGameStage({ gameId, stage, items }) {
  let user = null
  try { user = (await viewSession())?.user ?? null } catch { user = null }
  if (!user) return { ok: false, reason: 'guest' }
  const { data, error } = await supabase.rpc('memory_game_stage', { p_game_id: gameId, p_stage: stage, p_items: items })
  if (error) {
    const missing = error.code === 'PGRST202' || /memory_game_stage/.test(error.message ?? '')
    console.error('[MEMORY] memory_game_stage:', error.message)
    // 'net' — запрос не дошёл (нет сети): этап можно отложить и дослать; 'rpc' — сервер ответил ошибкой: досылать бессмысленно
    const offline = !error.code && /fetch|network|load failed|timeout/i.test(error.message ?? '')
    return { ok: false, reason: missing ? 'no_rpc' : offline ? 'net' : 'rpc' }
  }
  dbg('[MEMORY] memory_game_stage →', data)
  if (data?.ok && data.written) notifyMemoryChanged()
  return data ?? { ok: false, reason: 'rpc' }
}

/** Ключ игры (8…64 знака): один на игру, по нему сервер не пишет этап второй раз */
export const newGameId = () => globalThis.crypto?.randomUUID?.() ?? `g${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')}`
