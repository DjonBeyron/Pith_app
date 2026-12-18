import { describe, it, expect } from 'vitest'
import { cleanOutputOf, hushClean, normalizeBuffer, gainFor, CLEAN, PRESETS } from './audioLoudness.js'

const ctxOf = () => { const made = []; const node = kind => { const n = { kind, to: null, connect(x) { n.to = x }, gain: { value: 1 }, threshold: { value: 0 }, ratio: { value: 0 }, knee: { value: 0 }, attack: { value: 0 }, release: { value: 0 } }; made.push(n); return n }
  return { made, destination: { kind: 'dest' }, createDynamicsCompressor: () => node('comp'), createBiquadFilter: () => node('eq'), createWaveShaper: () => node('shape'), createGain: () => node('gain') } }

describe('чистый путь голосов финала', () => {
  it('выход — один страховочный лимитер прямо в destination: без среза низов, сжатия и «потолка»', () => {
    const ctx = ctxOf()
    const out = cleanOutputOf(ctx)
    expect(ctx.made.map(n => n.kind)).toEqual(['comp', 'gain']) // лимитер и единичное усиление-«тише» (hushClean): без среза низов и сжатия
    expect(out.to).toBe(ctx.made[1]); expect(ctx.made[1].to).toBe(ctx.destination)
    expect(hushClean(ctx, true)).toBe(true); expect(ctx.made[1].gain.value).toBe(0)
    hushClean(ctx, false); expect(ctx.made[1].gain.value).toBe(1)
    expect(out.threshold.value).toBe(-1.5); expect(out.ratio.value).toBe(20)
    expect(cleanOutputOf(ctx)).toBe(out) // один на контекст
  })
  it('нормализация — только по пику: громкость ниже, чем у режима игры, и пик не выше −1 dBFS', () => {
    const lv = { peak: 0.5, rms: 0.05 }
    expect(gainFor(lv, CLEAN)).toBeCloseTo(0.891 / 0.5, 2)
    const quiet = { peak: 0.3, rms: 0.08 }
    expect(gainFor(quiet, PRESETS.cap3)).toBeGreaterThan(gainFor(quiet, CLEAN))
    const data = new Float32Array(4410).map((_, i) => 0.5 * Math.sin(i / 5))
    const buf = { numberOfChannels: 1, sampleRate: 44100, getChannelData: () => data }
    normalizeBuffer(buf, 'т', { log: () => {}, p: CLEAN })
    expect(Math.max(...data)).toBeLessThanOrEqual(0.9)
  })
})
