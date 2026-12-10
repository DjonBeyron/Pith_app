import { describe, it, expect } from 'vitest'
import { stretchPlan, stretchSamples, stretchBuffer } from './voiceStretch.js'

const SR = 16000
const tone = (hz, sec) => Float32Array.from({ length: Math.round(SR * sec) }, (_, i) => Math.cos((2 * Math.PI * hz * i) / SR))
const crossings = y => { let n = 0; for (let i = 1; i < y.length; i++) if ((y[i - 1] < 0) !== (y[i] < 0)) n += 1; return n }

describe('voiceStretch — замедление речи без смены тона', () => {
  it('темп 0,88: звук длиннее в 1/0,88 раза, высота тона та же, громкость не проваливается', () => {
    const x = tone(200, 1)
    const y = stretchSamples(x, stretchPlan(x, 0.88, SR))
    expect(y.length).toBe(Math.ceil(x.length / 0.88))
    const hz = crossings(y) / 2 / (y.length / SR)
    expect(Math.abs(hz - 200)).toBeLessThan(4)
    let min = 1
    for (let i = 400; i < y.length - 800; i += 160) { let peak = 0; for (let j = 0; j < 160; j++) peak = Math.max(peak, Math.abs(y[i + j])); min = Math.min(min, peak) }
    expect(min).toBeGreaterThan(0.8)
  })

  it('начало файла не срезается: первые отсчёты переносятся как есть', () => {
    const x = tone(300, 0.5)
    const y = stretchSamples(x, stretchPlan(x, 0.75, SR))
    for (let i = 0; i < 100; i++) expect(y[i]).toBeCloseTo(x[i], 5)
  })

  it('stretchBuffer: новый буфер тем же числом каналов; темп 1 или нет контекста — null', () => {
    const data = [tone(200, 0.3), tone(200, 0.3)]
    const buf = { numberOfChannels: 2, sampleRate: SR, getChannelData: c => data[c] }
    const ctx = { createBuffer: (chs, len, sr) => { const d = Array.from({ length: chs }, () => new Float32Array(len)); return { numberOfChannels: chs, length: len, sampleRate: sr, duration: len / sr, getChannelData: c => d[c] } } }
    const out = stretchBuffer(buf, 0.88, ctx)
    expect(out.numberOfChannels).toBe(2); expect(out.duration).toBeCloseTo(0.3 / 0.88, 2)
    expect(Array.from(out.getChannelData(0).slice(0, 50))).toEqual(Array.from(out.getChannelData(1).slice(0, 50)))
    expect(stretchBuffer(buf, 1, ctx)).toBeNull(); expect(stretchBuffer(buf, 0.88, null)).toBeNull()
  })
})
