import { supabase } from './supabase.js'
import { viewSession } from './viewSession.js'
import { dbg } from '../lib/debug.js'
import { readIntro, writeIntro, mergeIntro, fromProfile, toProfile, emptyIntro, introVisit, markOffered, markDeclined, markPlaying, markAborted, markPlayed, markDone, patchResult } from '../lib/intro/introState.js'

// Состояние «знакомства» (первая игра «Встряхни память», shared/lib/intro/introState.js): устройство + профиль.
// Гость: всё на устройстве (localStorage pithy_intro_v1). Вошедший: колонки user_profiles.intro_* (миграция 20261228130000_intro_state.sql), запись — RPC set_intro_result
// (сервер сводит присланное с тем, что уже есть: «пройдено» не откатывается, счётчики и даты — по максимуму).
// Перенос гостя: при входе локальное состояние гостя сводится с профилем (mergeIntro: «пройдено» из профиля главнее) и уходит в профиль — как память гостя (memoryApi.importGuestMemory).
// Чужое локальное состояние (на устройстве раньше был другой аккаунт) в профиль не идёт — берётся профиль.
// Миграция не применена или нет сети — МЯГКИЙ отказ: работаем с устройством, приложение не падает.
// Режим «новенький» (newbieSim.js): viewSession() отдаёт «гостя», а ключ pithy_intro_v1 живёт в песочнице — владелец проходит знакомство заново, профиль не трогается.
const COLS = 'intro_done_at, intro_skipped_at, intro_declines, intro_result, intro_offered_at, intro_played_at'

let soft = false // сервер без миграции: больше не спрашиваем до перезагрузки
const missing = error => error?.code === 'PGRST202' || error?.code === '42703' || error?.code === 'PGRST204' || /intro_|set_intro_result/.test(error?.message ?? '')

async function userId() {
  try { return (await viewSession())?.user?.id ?? null } catch { return null }
}

/** Строка профиля → состояние; null — прочитать не вышло (нет миграции, сети, строки) */
async function fetchProfileIntro(uid) {
  if (soft) return null
  const { data, error } = await supabase.from('user_profiles').select(COLS).eq('id', uid).maybeSingle()
  if (error) {
    if (missing(error)) { soft = true; dbg('[INTRO] нет колонок intro_* — применить миграцию 20261228130000_intro_state.sql') } else dbg('[INTRO] профиль не прочитан:', error.message)
    return null
  }
  return data ? fromProfile(data) : null
}

/** Отправить состояние в профиль. → состояние профиля после сведения | null (мягкий отказ) */
async function pushProfileIntro(state) {
  if (soft) return null
  const { data, error } = await supabase.rpc('set_intro_result', { p_state: toProfile(state) })
  if (error) {
    if (missing(error)) { soft = true; dbg('[INTRO] нет RPC set_intro_result — применить миграцию 20261228130000_intro_state.sql') } else dbg('[INTRO] set_intro_result:', error.message)
    return null
  }
  return data?.ok ? fromProfile(data) : null
}

const same = (a, b) => JSON.stringify(toProfile(a)) === JSON.stringify(toProfile(b))

/**
 * Состояние знакомства сейчас. Гость — с устройства. Вошедший — профиль, сведённый с устройством (перенос гостя; локальное состояние другого аккаунта отбрасывается);
 * если на устройстве было больше, чем в профиле, — досылается. Никогда не бросает. → состояние (introState)
 */
export async function loadIntro() {
  const local = readIntro()
  const uid = await userId()
  if (!uid) return local
  const mine = local.owner && local.owner !== uid ? { ...emptyIntro(), visits: local.visits, lastVisitAt: local.lastVisitAt } : local
  const remote = await fetchProfileIntro(uid)
  if (!remote) return writeIntro({ ...mine, owner: uid })
  const merged = mergeIntro(mine, remote, uid)
  if (!same(merged, remote)) {
    const back = await pushProfileIntro(merged)
    if (back) return writeIntro(mergeIntro(merged, back, uid))
  }
  return writeIntro(merged)
}

/** Записать состояние: на устройство сразу, в профиль — если вошёл (ответ сервера сводится обратно). → состояние */
export async function saveIntro(state) {
  const local = writeIntro(state)
  const uid = await userId()
  if (!uid || (local.owner && local.owner !== uid)) return local
  const back = await pushProfileIntro(local)
  // Пока шёл запрос, на устройство могли записать ещё (отметки итога: слова положены, уровень учтён) — сводим ответ с тем, что на
  // устройстве СЕЙЧАС, а не со снимком до запроса: иначе поздний ответ стёр бы отметку, и уровень игры применился бы второй раз
  const cur = readIntro()
  if (cur.owner && cur.owner !== uid) return cur
  return back ? writeIntro(mergeIntro({ ...cur, owner: uid }, back, uid)) : writeIntro({ ...cur, owner: uid })
}

const act = fn => (...args) => saveIntro(fn(readIntro(), ...args))

/** Начало сессии приложения (один раз на открытие, до introDecision): посещение; приглашение прошлой сессии без игры — отказ. → состояние, сведённое с профилем */
export async function beginIntroSession(now = Date.now()) {
  const loaded = await loadIntro()
  const next = introVisit(loaded, now)
  return next.declines !== loaded.declines ? saveIntro(next) : writeIntro(next) // посещения — дело устройства; в профиль идём, только если появился отказ
}

/** Приглашение показано */
export const introOffered = act((s, now = Date.now()) => markOffered(s, now))
/** «Не сейчас» */
export const introDeclined = act((s, now = Date.now()) => markDeclined(s, now))
/** Игра началась: только устройство (в профиле шага «играет» нет) */
export const introPlaying = (now = Date.now()) => writeIntro(markPlaying(readIntro(), now))
/** Игру бросили посреди: снова приглашение, следующая игра — заново (только устройство) */
export const introAborted = () => writeIntro(markAborted(readIntro()))
/** Игра сыграна: result — introOutcome (pitrace/intro/introOutcome.js) */
export const introPlayed = act((s, result, now = Date.now()) => markPlayed(s, result, now))
/** Знакомство пройдено (рассказ во вкладке «Моя память» досмотрен) */
export const introDone = act((s, now = Date.now()) => markDone(s, now))
/** Дополнить итог (например { seededAt, levelAt }) */
export const introPatchResult = act((s, patch) => patchResult(s, patch))

/** Только для тестов: забыть «сервер без миграции» */
export const resetIntroApi = () => { soft = false }
