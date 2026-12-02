// Когда предлагать мини-игру «Знакомство» (решение владельца 2026-12-02: по сигналу трудности, а не «после 4–5 досмотров»). Чистая функция; показ и текст — лента (этап 4).
// Игра нужна тем, кому лента не подошла, поэтому повод — их же сигнал: ответ Питу «слишком быстро» / «слишком просто» и три быстрых пролиста подряд. Спокойно смотрящим — позже ('calm': от CALM_WATCHED досмотров).
// Не предлагаем: игра пройдена; контрольная группа; уровень уже известен уверенно (обе оси, levelRules.CONFIDENT_SIGMA) — это же заменяет «перепроверку через месяц»;
// человек отказался MAX_DECLINES раз; с прошлого предложения прошло меньше RETRY_MS (предложено, ждёт подтверждения владельца).
import { CONFIDENT_SIGMA } from '../../../shared/lib/level/levelRules.js'

export const TRIGGERS = ['too_fast', 'too_easy', 'quick_skips', 'calm']
export const CALM_WATCHED = 4
export const MAX_DECLINES = 3
export const RETRY_MS = 3 * 24 * 60 * 60 * 1000

const confident = level => ['ear', 'vocab'].every(k => (level?.[k]?.sigma ?? 1) <= CONFIDENT_SIGMA)

/** → { ok, reason }: reason — 'done' | 'control' | 'confident' | 'declined' | 'recent' | 'not_yet' | null */
export function introOffer({ trigger, done = false, control = false, level = null, declines = 0, lastOfferAt = 0, watched = 0, now = Date.now() } = {}) {
  const no = reason => ({ ok: false, reason })
  if (done) return no('done')
  if (control) return no('control')
  if (confident(level)) return no('confident')
  if (declines >= MAX_DECLINES) return no('declined')
  if (lastOfferAt && now - lastOfferAt < RETRY_MS) return no('recent')
  if (!TRIGGERS.includes(trigger)) return no('not_yet')
  if (trigger === 'calm' && watched < CALM_WATCHED) return no('not_yet')
  return { ok: true, reason: null }
}
