import { describe, it, expect, vi } from 'vitest'
import { micCue, CUES, CUE_MS, CUE_VOL } from './micCue.js'

function fake(state = 'running') {
  const osc = { type: '', frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(n => n), start: vi.fn(), stop: vi.fn() }
  const gain = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(n => n) }
  const dest = { d: 1 }
  const ctx = { state, currentTime: 5, destination: dest, createOscillator: () => osc, createGain: () => gain }
  return { ctx, osc, gain, dest }
}

describe('micCue — сигналы включения и выключения микрофона', () => {
  it('«включился» идёт вверх, «выключился» вниз; короткий и тихий', () => {
    expect(CUES.on[1]).toBeGreaterThan(CUES.on[0]); expect(CUES.off[1]).toBeLessThan(CUES.off[0])
    expect(CUE_MS).toBeLessThanOrEqual(90); expect(CUE_VOL).toBeLessThanOrEqual(0.05)
    for (const kind of ['on', 'off']) {
      const f = fake()
      expect(micCue(kind, { gameCtx: () => f.ctx, output: () => f.dest, isOn: () => true })).toBe(true)
      expect(f.osc.frequency.setValueAtTime).toHaveBeenCalledWith(CUES[kind][0], expect.any(Number))
      expect(f.osc.frequency.exponentialRampToValueAtTime.mock.calls[0][0]).toBe(CUES[kind][1])
      expect(f.gain.gain.linearRampToValueAtTime.mock.calls[0][0]).toBeLessThanOrEqual(CUE_VOL)
    }
  })
  it('цепочка громкости игры — вдвое тише', () => {
    const f = fake()
    micCue('on', { gameCtx: () => f.ctx, output: () => ({ chain: 1 }), isOn: () => true })
    expect(f.gain.gain.linearRampToValueAtTime.mock.calls[0][0]).toBeCloseTo(CUE_VOL / 2)
  })
  it('нет контекста / контекст не запущен / выключено / неизвестный вид — тишина, без ошибок', () => {
    const f = fake('suspended')
    expect(micCue('on', { gameCtx: () => null, isOn: () => true })).toBe(false)
    expect(micCue('on', { gameCtx: () => f.ctx, output: () => f.dest, isOn: () => true })).toBe(false)
    expect(micCue('on', { gameCtx: () => fake().ctx, isOn: () => false })).toBe(false)
    expect(micCue('zzz', { gameCtx: () => fake().ctx, isOn: () => true })).toBe(false)
    expect(micCue('on', { gameCtx: () => { throw new Error('x') }, isOn: () => true })).toBe(false)
  })
})
