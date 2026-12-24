import { describe, it, expect } from 'vitest'
import { planMediaMs, audioFrac } from './useSceneClockRing.js'
import { createClockRing, JOINT_MS, COAST_MS, CRAWL_MS, SLOW, FAST } from './sceneClockRingModel.js'

const scene = { timeline: [
  { who: 'a', text: 'раз', audioUrl: 'u1', audioMeta: { durationMs: 2000 } },
  { who: 'a', text: 'два', audioUrl: 'u2', wordTimings: [{ start: 0, end: 5.5 }, { start: 5.5, end: 6 }] },
  { who: 'a', text: 'без файла' },
] }

// Прогон прохода: файлы plan, фактические задержки старта каждого файла waits (мс); значение — каждые 10 мс
function runPass(plan, waits, { block = [] } = {}) {
  const m = createClockRing(plan)
  const out = []
  let t = 0, was = false
  m.reset(0)
  const sample = (until, obs) => {
    for (; t < until; t += 10) {
      const o = obs(t)
      // как в хуке: новый план раз в 200 мс либо сразу, как звук пошёл / встал; block — главный поток занят: опроса нет, ход идёт по прежнему плану
      if ((t % 200 === 0 || o.live !== was) && !block.some(([a, b]) => t >= a && t < b)) { was = o.live; m.plan(t, o) }
      out.push({ t, p: m.p(t) })
    }
  }
  plan.forEach((d, i) => {
    const w0 = t
    sample(w0 + waits[i], () => ({ index: i > 0 && t - w0 < 180 ? i - 1 : i, live: false, frac: 0 })) // номер реплики приходит с опозданием
    const s0 = t
    sample(s0 + d, now => ({ index: i, live: true, frac: (now - s0) / d }))
  })
  return { out, m, endAt: t }
}
const speeds = (out, from = 0) => out.map((x, i) => (i > 0 && x.t > from ? (x.p - out[i - 1].p) / 10 : null)).filter(v => v != null)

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

  it('до первого звука стоит в нуле', () => {
    const { out } = runPass([2550, 5250, 2410], [360, 530, 340])
    expect(out.filter(x => x.t < 360).every(x => x.p === 0)).toBe(true)
  })

  it('стыки как в журнале iPhone (0,53 и 0,34 с): кольцо не стоит, назад не идёт, скорость в пределах ±20 % от номинала, в конце — у единицы', () => {
    const plan = [2550, 5250, 2410]
    const { out, m, endAt } = runPass(plan, [360, 530, 340])
    const nominal = 1 / m.total
    const sp = speeds(out, 400) // после первого звука
    expect(Math.min(...sp)).toBeGreaterThan(nominal * 0.79)
    expect(Math.max(...sp)).toBeLessThan(nominal * 1.21)
    expect(1 - m.p(endAt)).toBeLessThan(0.02) // 'ended' доведёт до 1 без заметного скачка
    expect(1 - m.p(endAt)).toBeGreaterThanOrEqual(0)
  })

  it('главный поток занят на стыке 0,4 с (опроса нет) — ход не прерывается: его ведёт уже выданный план', () => {
    const plan = [2550, 5250, 2410]
    const { out, m } = runPass(plan, [360, 530, 340], { block: [[2900, 3300]] }) // конец первой реплики на 2910
    const sp = speeds(out, 400)
    expect(Math.min(...sp)).toBeGreaterThan(1 / m.total * 0.79)
  })

  it('файл не стартует дольше запаса: накат COAST_MS, ползок до CRAWL_MS и стоп — кольцо не убегает от звука', () => {
    const m = createClockRing([2000, 2000])
    m.reset(0)
    for (let t = 0; t <= 2000; t += 200) m.plan(t, { index: 0, live: true, frac: t / 2000 })
    for (let t = 2200; t <= 6000; t += 200) m.plan(t, { index: 0, live: false, frac: 0 })
    expect(m.p(6000) * m.total).toBeCloseTo(2000 + CRAWL_MS, 0)
    expect(COAST_MS).toBeGreaterThan(JOINT_MS)
  })

  it('убежало вперёд — замедляется (SLOW), отстало — догоняет (FAST); повтор реплики возвращает к её началу', () => {
    const m = createClockRing([4000, 4000])
    m.reset(0)
    m.plan(0, { index: 0, live: true, frac: 0.5 }) // звук на 2000, кольцо на 0 — догоняем
    expect(m.p(200) * m.total).toBeCloseTo(200 * FAST, 0)
    m.plan(200, { index: 0, live: true, frac: 0 }) // звук позади
    m.plan(400, { index: 0, live: true, frac: 0.01 })
    const v = m.p(400) * m.total
    expect((m.p(600) * m.total - v) / 200).toBeCloseTo(SLOW, 2)
    m.plan(600, { index: 1, live: true, frac: 0.5 })
    m.rebase(0, 800)
    expect(m.p(800)).toBe(0)
  })
})
