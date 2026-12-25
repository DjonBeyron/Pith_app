import { describe, it, expect, vi } from 'vitest'
import { soundGate } from './soundGate.js'

const audio = () => ({ paused: false, ended: false, currentTime: 0.3, pause: vi.fn(function () { this.paused = true }) })

describe('soundGate: опоздавший и ненужный звук глушится', () => {
  it('зазвучал вовремя — играет; позже срока — пауза и в начало', () => {
    let t = 0
    const a = audio(), rec = {}, ok = soundGate(250, () => t)
    ok.element(a, rec); t = 200
    expect(ok.started()).toBe(true)
    const late = soundGate(250, () => t)
    late.element(a, rec); t = 700
    expect(late.started()).toBe(false)
    expect(a.pause).toHaveBeenCalledTimes(1)
    expect([a.currentTime, rec.итог]).toEqual([0, 'отменён: опоздал'])
  })
  it('cancel останавливает играющий и не даёт зазвучать ещё не стартовавшему', () => {
    const a = audio(), g = soundGate(250, () => 0), source = { stop: vi.fn() }
    g.element(a); g.cancel()
    expect(a.pause).toHaveBeenCalled()
    expect(g.stale()).toBe(true)
    const web = soundGate(250, () => 0)
    web.source(source); web.cancel()
    expect(source.stop).toHaveBeenCalled()
  })
  it('старый пропуск не трогает новый запуск того же элемента', () => {
    const a = audio(), first = soundGate(250, () => 0), second = soundGate(250, () => 0)
    first.element(a); second.element(a); first.cancel()
    expect(a.pause).not.toHaveBeenCalled()
  })
})
