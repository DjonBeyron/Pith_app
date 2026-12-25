import { describe, it, expect, vi, afterEach } from 'vitest'
import { loopTyping } from './typingLoop.js'

afterEach(() => vi.useRealTimers())
const run = (length, stopAt = 20000) => {
  vi.useFakeTimers()
  let t = 0
  const at = [], cancel = vi.fn()
  const stop = loopTyping(() => length, { play: () => at.push(t), gateOf: () => ({ cancel }), now: () => t })
  for (; t < stopAt; t += 50) vi.advanceTimersByTime(50)
  stop()
  return { at, cancel }
}

describe('loopTyping: «печатает» один раз, сколько бы ни шли точки', () => {
  it('обычные, длинные и бессрочные точки — один звук', () => {
    expect(run(1400).at).toHaveLength(1)
    expect(run(6384).at).toHaveLength(1)
    expect(run(Infinity).at).toHaveLength(1)
  })
  it('остановка отменяет звук', () => expect(run(1400).cancel).toHaveBeenCalledTimes(1))
})
