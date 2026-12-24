import { describe, it, expect } from 'vitest'
import { planMediaMs, audioFrac } from './useSceneClockRing.js'
import { ringTimeline, soundPos, ringFix, ringEnd, soundUsable, JOINT_MS, FIX_ON_MS, FIX_OFF_MS, RATE_SLOW, RATE_FAST } from './sceneClockRingModel.js'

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

  it('обычный ход: расхождение меньше 350 мс — скорость 1; поправка включается с 350 мс и держится до 100 мс', () => {
    for (const e of [0, 60, -74, 200, -349, NaN]) expect(ringFix(e, 1)).toBe(1)
    expect(ringFix(FIX_ON_MS, 1)).toBe(RATE_FAST); expect(ringFix(-FIX_ON_MS, 1)).toBe(RATE_SLOW)
    expect(ringFix(-200, RATE_SLOW)).toBe(RATE_SLOW); expect(ringFix(-(FIX_OFF_MS - 1), RATE_SLOW)).toBe(1)
    expect(ringFix(200, RATE_FAST)).toBe(RATE_FAST); expect(ringFix(50, RATE_FAST)).toBe(1)
    expect(ringFix(150, RATE_SLOW)).toBe(1) // проскочили в другую сторону
  })

  it('прогон по журналам iPhone (стыки по часам 0,57–0,83 с при закладке 0,7): скорость не меняется ни разу, в конце кольцо у единицы', () => {
    for (const waits of [[0, 568, 615], [0, 828, 692], [0, 820, 611], [0, 830, 689], [0, 830, 830], [0, 568, 568]]) {
      const plan = [2550, 5250, 2410], tl = ringTimeline(plan)
      let ring = 0, rate = 1, t = 0, changes = 0
      plan.forEach((d, i) => {
        for (const end = t + waits[i]; t < end; t += 10) ring += 10 * rate // стык: кольцо идёт само
        for (const s0 = t, end = t + d; t < end; t += 10) {
          if (t % 500 === 0) { const r = ringFix(soundPos(tl, plan, i, (t - s0) / d) - ring, rate); if (r !== rate) { rate = r; changes += 1 } }
          ring += 10 * rate
        }
      })
      expect(changes).toBe(0)
      expect(Math.abs(tl.total - ring) / tl.total).toBeLessThan(0.03)
      expect(ringEnd(Math.min(ring, tl.total), tl.total).finish).toBe(true)
    }
  })

  it('долгий простой звука (кольцо убежало на 600 мс): одна поправка и одно возвращение', () => {
    let err = -600, rate = 1, changes = 0
    for (let k = 0; k < 20; k++) { const r = ringFix(err, rate); if (r !== rate) { rate = r; changes += 1 } err += (1 - rate) * 500 }
    expect(changes).toBe(2); expect(rate).toBe(1); expect(Math.abs(err)).toBeLessThan(FIX_OFF_MS)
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
