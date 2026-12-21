import { describe, it, expect } from 'vitest'
import { createDropQueue, DROP_WAIT, DROP_MS, HIT_AT, DROP_GAP } from './dropQueue.js'

describe('очередь падений', () => {
  it('первый предмет падает через DROP_WAIT, удар — на HIT_AT анимации', () => {
    const r = createDropQueue().claim(1000)
    expect(r.delay).toBe(DROP_WAIT)
    expect(r.hit).toBe(Math.round(DROP_WAIT + DROP_MS * HIT_AT))
  })
  it('предметы, появившиеся одновременно (салат и пицца), падают строго по очереди', () => {
    const q = createDropQueue()
    const a = q.claim(0), b = q.claim(0), c = q.claim(0)
    expect(b.delay).toBeGreaterThanOrEqual(a.delay + DROP_MS + DROP_GAP)
    expect(c.delay).toBeGreaterThanOrEqual(b.delay + DROP_MS + DROP_GAP)
    expect(b.hit).toBeGreaterThan(a.delay + DROP_MS) // удар второго — после осадки первого
  })
  it('предмет, пришедший после того, как очередь свободна, ждёт только DROP_WAIT', () => {
    const q = createDropQueue()
    q.claim(0)
    expect(q.claim(10000).delay).toBe(DROP_WAIT)
  })
  it('предмет, пришедший посреди падения предыдущего, ждёт его конца', () => {
    const q = createDropQueue()
    q.claim(0) // падает 450…1450, свободно с 1670
    const r = q.claim(800)
    expect(800 + r.delay).toBe(DROP_WAIT + DROP_MS + DROP_GAP)
  })
})
