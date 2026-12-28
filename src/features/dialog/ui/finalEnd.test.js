import { describe, it, expect, vi, afterEach } from 'vitest'
import { hintsOf } from './useDialogEnd.js'
import { finalSummaryProps } from './finalSummary.js'
import { outroMessages } from './dialogChatText.js'
import { buildStats } from './dialogStats.js'
import { starsInfo } from '../engine/dialogStars.js'
import { watchIdle, VOICE_SKIP_OFFSET_MS } from './useChatFinish.js'
import { starsText } from './dialogStarsText.js'

// Один счёт подсказок (dialogStars.hintsUsed) — на звезду, карточку-итог, кружок-прощание и билет
const state = sampled => ({ done: true, sampled, assisted: [], got: [], targetHits: [] })
const view = sampled => {
  const summary = { stars: starsInfo(state(sampled), {}), lights: { used: 0 } }
  const out = outroMessages({ stats: buildStats([], summary, {}), summary, dialog: {} })
  return { summary, card: out.find(m => m.id === 'report').data.helps, closing: out.find(m => m.id === 'closing').lines[0] }
}

describe('подсказки за разговор — один счёт', () => {
  it('пилюли без голосовых просьб: карточка, кружок и билет видят одно число', () => {
    const none = view([]), two = view(['a', 'b'])
    expect([hintsOf(two.summary), two.card]).toEqual([2, 2])
    expect([hintsOf(none.summary), none.card]).toEqual([0, 0])
    expect(two.closing).not.toBe(none.closing)
  })
  it('экран итога: билет, звёзды, предупреждение о сбое', () => {
    const summary = view(['a']).summary
    const p = finalSummaryProps({ result: { summary, baseXp: 5 }, paid: { awarded: 12, ticket: { ok: true }, failed: true }, retry: () => {}, lessonId: 'L1' })
    expect(p).toMatchObject({ earnedXp: 12, baseXp: 5, ticket: { ok: true, hints: 1 }, stars: { earned: summary.stars.count } })
    expect(p.warn.text).toMatch(/не дошли/)
  })
})

describe('watchIdle', () => {
  afterEach(() => vi.useRealTimers())
  it('не запускали — ждём first; играет — отсчёт стоит; остановили — stopped', () => {
    vi.useFakeTimers()
    let on = false
    const late = vi.fn()
    watchIdle(() => on, late, { first: 3000, stopped: 900 })
    vi.advanceTimersByTime(2700)
    on = true; vi.advanceTimersByTime(10000)
    expect(late).not.toHaveBeenCalled()
    on = false; vi.advanceTimersByTime(900)
    expect(late).toHaveBeenCalledTimes(1)
  })
})

describe('ровно одна подсказка — честные тексты', () => {
  it('Пит не говорит «без подсказок»', () => {
    const one = starsText({ stars: starsInfo(state(['a']), {}) })
    expect(one).toMatch(/всего с одной подсказкой/)
    expect(one).not.toMatch(/без подсказок/)
    expect(starsText({ stars: starsInfo(state([]), {}) })).toMatch(/без подсказок/)
  })
  it('голосовое ждём 20 секунд, пока его не запустили', () => {
    vi.useFakeTimers()
    const skip = vi.fn()
    watchIdle(() => false, skip, { first: VOICE_SKIP_OFFSET_MS })
    vi.advanceTimersByTime(19500)
    expect(skip).not.toHaveBeenCalled()
    vi.advanceTimersByTime(900)
    expect(skip).toHaveBeenCalled()
    vi.useRealTimers()
  })
})
