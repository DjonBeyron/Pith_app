import { describe, it, expect } from 'vitest'
import { planMediaMs, audioFrac } from './useSceneClockRing.js'
import { ringTimeline, soundPos, catchRate, catchMs, jointRate, ringEnd, soundUsable, SLOW, FAST, CRAWL, STOP, LAST_MIN, COAST_MS, BEHIND_MS, STALL_MS } from './sceneClockRingModel.js'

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

  it('шкала прохода — чистое время звука, без закладок на стыки', () => {
    const plan = [2550, 5250, 2410]
    const tl = ringTimeline(plan)
    expect(tl.starts).toEqual([0, 2550, 7800])
    expect(tl.total).toBe(10210)
    expect(soundPos(tl, plan, 0, 0.5)).toBe(1275)
    expect(soundPos(tl, plan, 1, 0)).toBe(2550)
    expect(soundPos(tl, plan, 2, 1)).toBe(tl.total)
  })

  it('звук пошёл: опережение съедается замедлением, ускорение — только при отставании больше 350 мс', () => {
    expect(catchRate({ ahead: 30 })).toBe(1); expect(catchRate({ ahead: -200 })).toBe(1); expect(catchRate({ ahead: NaN })).toBe(1)
    expect(catchRate({ ahead: 150 })).toBe(SLOW); expect(catchRate({ ahead: 830 })).toBe(SLOW)
    expect(catchRate({ ahead: -(BEHIND_MS + 1) })).toBe(FAST)
    expect(Math.round(catchMs(150, SLOW))).toBe(1250); expect(catchMs(-400, FAST)).toBeCloseTo(4000); expect(catchMs(100, 1)).toBe(Infinity); expect(catchMs(100, FAST)).toBe(Infinity)
  })

  it('последняя реплика: скорость такая, чтобы прийти в 1 ровно к концу файла, но не ниже 0,8', () => {
    expect(catchRate({ ahead: 211, last: true, ringLeft: 2410 - 211, soundLeft: 2410 })).toBe(0.91)
    expect(catchRate({ ahead: 450, last: true, ringLeft: 1950, soundLeft: 2400 })).toBe(0.81)
    expect(catchRate({ ahead: 800, last: true, ringLeft: 1600, soundLeft: 2400 })).toBe(LAST_MIN)
    expect(catchRate({ ahead: 40, last: true, ringLeft: 2000, soundLeft: 2040 })).toBe(1)
  })

  it('стык: накат 1×, с опережения 450 мс — ползок, без звука дольше 1,2 с — стоит; начатое замедление не отменяется', () => {
    expect(jointRate(100, 100, 1)).toBe(1); expect(jointRate(COAST_MS - 1, 449, 1)).toBe(1)
    expect(jointRate(COAST_MS, 450, 1)).toBe(CRAWL); expect(jointRate(600, 900, CRAWL)).toBe(CRAWL)
    expect(jointRate(600, STALL_MS + 1, CRAWL)).toBe(STOP)
    expect(jointRate(100, 100, SLOW)).toBe(SLOW); expect(jointRate(-400, 100, FAST)).toBe(1); expect(jointRate(100, 100, STOP)).toBe(1)
  })

  it('прогон по стыкам iPhone (0,15…0,83 с): только замедления, скорость 0,8…1 вне ползка, к концу кольцо у единицы', () => {
    for (const joints of [[144, 150], [211, 221], [150, 600], [800, 300], [830, 689], [568, 615]]) {
      const plan = [2550, 5250, 2410], tl = ringTimeline(plan)
      let ring = 0, rate = 1, minRate = 1, maxRate = 1, changes = 0
      const set = r => { if (r !== rate) { rate = r; changes += 1 } }
      plan.forEach((d, i) => {
        if (i) { for (let t = 0; t < joints[i - 1]; t += 10) { set(jointRate(ring - tl.starts[i], t, rate)); ring += 10 * rate } } // стык
        const ahead = ring - tl.starts[i], last = i === plan.length - 1
        set(catchRate({ ahead, last, ringLeft: tl.total - ring, soundLeft: d }))
        const until = last ? Infinity : catchMs(ahead, rate)
        for (let t = 0; t < d; t += 10) { if (t >= until) set(1); if (rate !== CRAWL) { minRate = Math.min(minRate, rate); maxRate = Math.max(maxRate, rate) } ring += 10 * rate }
      })
      expect(maxRate).toBe(1); expect(minRate).toBeGreaterThanOrEqual(LAST_MIN)
      expect(changes).toBeLessThanOrEqual(5)
      expect(Math.abs(tl.total - ring)).toBeLessThan(160)
      expect(ringEnd(Math.min(ring, tl.total), tl.total).finish).toBe(true)
    }
  })

  it('конец: малый остаток — сразу, большой — доводка за 200 мс', () => {
    expect(ringEnd(9900, 10000)).toMatchObject({ finish: true })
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
