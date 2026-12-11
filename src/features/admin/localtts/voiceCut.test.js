import { describe, it, expect } from 'vitest'
import { audioDuration, fitCut, clock } from './voiceCut.js'

describe('кусок записи для образца голоса', () => {
  it('длина по умолчанию — вся запись от выбранной секунды, без потолка 30 с', () => {
    expect(fitCut(0, null, 95.4)).toEqual({ start: 0, seconds: 95.4 })
    expect(fitCut(20, null, 95.4)).toEqual({ start: 20, seconds: 75.4 })
    expect(fitCut(0, 45, 95.4)).toEqual({ start: 0, seconds: 45 })
  })
  it('не выходит за запись и не короче 3 с', () => {
    expect(fitCut(90, 60, 95)).toEqual({ start: 90, seconds: 5 })
    expect(fitCut(200, 1, 95)).toEqual({ start: 92, seconds: 3 })
    expect(fitCut(-5, 1, null)).toEqual({ start: 0, seconds: 3 })
    expect(fitCut(4, 500, null)).toEqual({ start: 4, seconds: 500 })
  })
  it('длительность читается из метаданных; ошибка — null', async () => {
    const fake = d => () => { const a = { set src(_) { queueMicrotask(() => (d == null ? a.onerror?.() : a.onloadedmetadata?.())) }, duration: d }; return a }
    expect(await audioDuration('x', fake(61.2))).toBe(61.2)
    expect(await audioDuration('x', fake(null))).toBe(null)
    expect(await audioDuration('x', fake(Infinity))).toBe(null)
  })
  it('clock', () => { expect(clock(75.4)).toBe('1:15'); expect(clock(5)).toBe('0:05') })
})
