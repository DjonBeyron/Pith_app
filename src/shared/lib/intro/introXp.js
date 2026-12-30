import { readIntro } from './introState.js'

// XP за игру-знакомство (решение владельца 2026-12-29: «счётчик XP в игре виден — пусть начисляется»). Чистая часть, без сети.
// В игре счётчик HUD прибавляет XP за каждую принятую пилюлю — столько человек и видит к концу; итог игры несёт это число (result.xp,
// pitrace/intro/introOutcome.js). Начисляет сервер, один раз на профиль и не больше потолка (RPC claim_intro_xp, миграция
// 20261229120000_intro_xp.sql); сколько начислено — пишется в итог: result.xpGot. Гостю начислять некуда: число ждёт в итоге на
// устройстве и начисляется, когда он войдёт или зарегистрируется (состояние гостя переносится в профиль — introApi.loadIntro).
export const INTRO_XP_CAP = 48 // потолок с запасом: сейчас игра даёт до 12 слов × 2 XP за пилюлю = 24 (раньше — 8 слов × 2 прохода и «Допрос у Мии»); тот же — на сервере
const EVENT = 'pithy:intro-xp'

const whole = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0)

/** Сколько XP показал счётчик игры (в пределах потолка); 0 — нечего начислять */
export const seenXp = (state = readIntro()) => Math.min(INTRO_XP_CAP, whole(state?.result?.xp))

/** Сколько XP за знакомство начислено на самом деле; null — не начислено (гость, нет сети, сервер без миграции) */
export function grantedXp(state = readIntro()) {
  const got = state?.result?.xpGot
  return Number.isFinite(got) && got >= 0 ? got : null
}

/** Пора ли просить сервер начислить: игра сыграна, счётчик что-то показал, ещё не начислено, человек вошёл и итог — его */
export function xpPending(state, uid = null) {
  if (!uid || !state?.result || (state.step !== 'played' && state.step !== 'done')) return false
  if (state.owner !== uid) return false // итог ещё не сведён с профилем этого человека (introApi.loadIntro) — подождём
  return seenXp(state) > 0 && grantedXp(state) == null
}

/** XP начислен — сказать экрану (итог игры, рассказ Пита) */
export function notifyIntroXp(xp) {
  try { window.dispatchEvent(new CustomEvent(EVENT, { detail: { xp } })) } catch { /* нет окна (тесты) */ }
}
export function onIntroXp(fn) {
  if (typeof window === 'undefined') return () => {}
  const h = e => fn(e.detail?.xp ?? null)
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}
