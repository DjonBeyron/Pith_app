import { supabase } from './supabase.js'
import { viewSession } from './viewSession.js'
import { dbg } from '../lib/debug.js'

// XP за игру-знакомство — RPC claim_intro_xp (миграция 20261229120000_intro_xp.sql): сервер начисляет один раз на профиль и не
// больше своего потолка; повторный вызов (второе устройство, повтор после сбоя) возвращает уже начисленное, ничего не прибавляя.
// Гость, сбой сети, сервер без миграции — null: приложение работает как раньше, XP просто не начислен (попробуем в следующий раз).
let soft = false // сервер без миграции: больше не спрашиваем до перезагрузки
const missing = error => error?.code === 'PGRST202' || /claim_intro_xp/.test(error?.message ?? '')

/** → { xp, repeat } (начислено / было начислено раньше) | { wait: true } (рано, повторить позже) | null */
export async function claimIntroXp(xp) {
  if (soft) return null
  try {
    if (!(await viewSession())?.user) return null
    const { data, error } = await supabase.rpc('claim_intro_xp', { p_xp: Math.max(0, Math.floor(Number(xp) || 0)) })
    if (error) {
      if (missing(error)) { soft = true; dbg('[INTRO] нет RPC claim_intro_xp — применить миграцию 20261229120000_intro_xp.sql') } else dbg('[INTRO] claim_intro_xp:', error.message)
      return null
    }
    if (data?.reason === 'not_played') return { wait: true } // «сыграно» ещё не дошло до сервера (запрос в пути) — спросим позже
    if (!data?.ok || !Number.isFinite(data.xp)) { dbg('[INTRO] claim_intro_xp отказ:', data?.reason); return null }
    return { xp: data.xp, repeat: !!data.repeat }
  } catch (e) { dbg('[INTRO] claim_intro_xp сбой:', e?.message); return null }
}

/** Только для тестов */
export const resetIntroXpApi = () => { soft = false }
