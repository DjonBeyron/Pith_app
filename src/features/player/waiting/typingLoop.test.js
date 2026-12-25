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

describe('loopTyping: «печатает» на всё время точек', () => {
  it('обычные точки — один раз; длинные — повторы с паузой, без хвоста за концом', () => {
    expect(run(1400).at).toHaveLength(1)
    expect(run(5040).at).toHaveLength(3)
    expect(run(6384).at).toHaveLength(4)
  })
  it('без срока — не больше шести; остановка отменяет звук', () => {
    const r = run(Infinity)
    expect(r.at).toHaveLength(6)
    expect(r.cancel).toHaveBeenCalledTimes(1)
  })
})
