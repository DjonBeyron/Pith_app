import { describe, it, expect } from 'vitest'
import { planMediaMs, audioFrac } from './useSceneClockRing.js'
import { ringTimeline, soundPos, ringRate, ringEnd, soundUsable, jointRate, JOINT_MS, RATE_MIN, RATE_MAX, DEAD_MS } from './sceneClockRingModel.js'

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

  it('доля реплики: currentTime / duration элемента, до метаданных — по плану', () => {
    expect(audioFrac({ currentTime: 1, duration: 4 }, 9999)).toBe(0.25)
    expect(audioFrac({ currentTime: 1, duration: NaN }, 2000)).toBe(0.5)
    expect(audioFrac({ currentTime: 0, duration: 4 }, 2000)).toBe(0)
    expect(audioFrac(null, 2000)).toBe(0)
  })

  it('шкала прохода: файлы + стык между репликами; положение звука на ней', () => {
    const plan = [2550, 5250, 2410]
    const tl = ringTimeline(plan)
    expect(tl.starts).toEqual([0, 2550 + JOINT_MS, 2550 + 5250 + 2 * JOINT_MS])
    expect(tl.total).toBe(2550 + 5250 + 2410 + 2 * JOINT_MS)
    expect(soundPos(tl, plan, 0, 0.5)).toBe(1275)
    expect(soundPos(tl, plan, 1, 0)).toBe(2550 + JOINT_MS)
    expect(soundPos(tl, plan, 2, 1)).toBe(tl.total)
  })

  it('скорость: в мёртвой зоне ровно 1, дальше — мягко и в пределах 0,88…1,12', () => {
    expect(ringRate(0)).toBe(1); expect(ringRate(DEAD_MS - 1)).toBe(1); expect(ringRate(-DEAD_MS + 1)).toBe(1)
    expect(ringRate(100)).toBe(1.1); expect(ringRate(-100)).toBe(0.9)
    expect(ringRate(5000)).toBe(RATE_MAX); expect(ringRate(-5000)).toBe(RATE_MIN)
    expect(ringRate(NaN)).toBe(1)
  })

  it('прогон по журналу iPhone (стыки 0,53 и 0,34 с при закладке 0,4): расхождение сходит, скорость не выходит за пределы, в конце кольцо у единицы', () => {
    const plan = [2550, 5250, 2410], waits = [0, 530, 340], tl = ringTimeline(plan)
    let ring = 0, rate = 1, t = 0, minR = 1, maxR = 1, maxErr = 0
    plan.forEach((d, i) => {
      for (const end = t + waits[i]; t < end; t += 10) { if (t % 250 === 0) rate = 1; ring += 10 * rate } // стык: скорость 1
      for (const s0 = t, end = t + d; t < end; t += 10) {
        if (t % 250 === 0) { const err = soundPos(tl, plan, i, (t - s0) / d) - ring; rate = ringRate(err); maxErr = Math.max(maxErr, Math.abs(err)) }
        minR = Math.min(minR, rate); maxR = Math.max(maxR, rate)
        ring += 10 * rate
      }
    })
    expect(minR).toBeGreaterThanOrEqual(RATE_MIN); expect(maxR).toBeLessThanOrEqual(RATE_MAX)
    expect(maxErr).toBeLessThan(250)
    expect(Math.abs(tl.total - ring) / tl.total).toBeLessThan(0.02)
    expect(ringEnd(ring, tl.total).finish).toBe(true)
  })

  it('стык: в пределах закладки кольцо идёт само, дальше — притормаживает', () => {
    const tl = ringTimeline([2000, 2000])
    expect(jointRate(tl, 0, 2200)).toBe(1)
    expect(jointRate(tl, 0, 2000 + JOINT_MS + 1)).toBe(RATE_MIN)
    expect(jointRate(tl, 1, 4300)).toBe(1) // последняя реплика: дальше только конец
  })

  it('конец: малый остаток — сразу, большой — доводка за 200 мс', () => {
    expect(ringEnd(9800, 10000)).toMatchObject({ finish: true })
    const e = ringEnd(9000, 10000)
    expect(e.finish).toBe(false); expect(e.rate).toBe(5)
  })

  it('новый файл при старом номере реплики (номер приходит позже) в сверку не идёт', () => {
    const last = { index: 0, frac: 0.98 }
    expect(soundUsable({ live: true, index: 0, frac: 0.02 }, last)).toBe(false)
    expect(soundUsable({ live: true, index: 1, frac: 0.02 }, last)).toBe(true)
    expect(soundUsable({ live: true, index: 0, frac: 0.99 }, last)).toBe(true)
    expect(soundUsable({ live: false, index: 1, frac: 0.5 }, last)).toBe(false)
  })
})
