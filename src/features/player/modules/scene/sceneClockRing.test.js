import { describe, it, expect } from 'vitest'
import { planMediaMs, clockValue, audioFrac } from './useSceneClockRing.js'

const scene = { timeline: [
  { who: 'a', text: 'раз', audioUrl: 'u1', audioMeta: { durationMs: 2000 } },
  { who: 'a', text: 'два', audioUrl: 'u2', wordTimings: [{ start: 0, end: 5.5 }, { start: 5.5, end: 6 }] },
  { who: 'a', text: 'без файла' },
] }

describe('кольцо кружка по часам звука', () => {
  it('длины реплик: audioMeta → конец последнего слова → оценка по тексту', () => {
    const p = planMediaMs(scene)
    expect(p.slice(0, 2)).toEqual([2000, 6000])
    expect(p[2]).toBeGreaterThan(0)
  })

  it('значение строго пропорционально часам файла и сумме длин', () => {
    const plan = [2000, 6000, 2000]
    expect(clockValue({ plan, index: 0, frac: 0 })).toBe(0)
    expect(clockValue({ plan, index: 0, frac: 0.5 })).toBeCloseTo(0.1)
    expect(clockValue({ plan, index: 1, frac: 0.5 })).toBeCloseTo(0.5)
    expect(clockValue({ plan, index: 2, frac: 1 })).toBe(1)
    // равномерность: равные шаги часов файла — равные шаги кольца
    const v = [0, 0.25, 0.5, 0.75, 1].map(frac => clockValue({ plan, index: 1, frac }))
    for (let i = 1; i < v.length; i++) expect(v[i] - v[i - 1]).toBeCloseTo(0.15)
  })

  it('на стыке реплик не идёт назад: элемент уже держит новый файл (t = 0), а номер реплики ещё старый', () => {
    const plan = [2000, 6000, 2000]
    const end0 = clockValue({ plan, index: 0, frac: 1 })
    expect(clockValue({ plan, index: 0, frac: 0, floor: end0 })).toBe(end0) // старый номер, новый файл
    expect(clockValue({ plan, index: 1, frac: 0, floor: end0 })).toBe(end0) // новый номер, файл ещё не зазвучал — стоим, не прыгаем
    expect(clockValue({ plan, index: 1, frac: 0.1, floor: end0 })).toBeGreaterThan(end0)
  })

  it('доля реплики: currentTime / duration элемента, до метаданных — по плану', () => {
    expect(audioFrac({ currentTime: 1, duration: 4 }, 9999)).toBe(0.25)
    expect(audioFrac({ currentTime: 1, duration: NaN }, 2000)).toBe(0.5)
    expect(audioFrac({ currentTime: 0, duration: 4 }, 2000)).toBe(0)
    expect(audioFrac(null, 2000)).toBe(0)
  })
})
