import { describe, it, expect } from 'vitest'
import { startLagWatch, sceneWhat } from './dialogLag.js'

function setup(windowMs = 1000) {
  const lines = [], doc = { visibilityState: 'visible', subs: {}, addEventListener(n, f) { this.subs[n] = f }, removeEventListener(n) { delete this.subs[n] } }
  let cb = null, cancelled = 0
  const stop = startLagWatch({ what: () => 'listening запись', log: (k, d) => lines.push([k, d]), raf: f => { cb = f; return 1 }, caf: () => { cancelled += 1 }, doc, windowMs })
  let t = 0
  const frame = d => { t += d; cb(t) }
  return { lines, doc, frame, stop, cancelled: () => cancelled }
}

describe('dialogLag — журнал лагов сцены', () => {
  it('ровные кадры журнал не трогают', () => {
    const s = setup()
    for (let i = 0; i < 200; i++) s.frame(16.7)
    expect(s.lines).toEqual([])
  })
  it('медленные кадры — одной строкой за окно: fps, сколько > 50 и > 100 мс, худший и что было на экране', () => {
    const s = setup()
    s.frame(16); for (let i = 0; i < 20; i++) s.frame(16); s.frame(70); s.frame(130); for (let i = 0; i < 40; i++) s.frame(16)
    expect(s.lines.length).toBe(1)
    expect(s.lines[0][0]).toBe('lag')
    expect(s.lines[0][1]).toMatchObject({ over50: 2, over100: 1, worst: 130, at: 'listening запись' })
  })
  it('замирание ≥ 250 мс пишется сразу', () => {
    const s = setup()
    s.frame(16); s.frame(16); s.frame(400)
    expect(s.lines[0]).toEqual(['lag', { freeze: 400, at: 'listening запись' }])
  })
  it('фон и возврат лагом не считаются; stop снимает цикл и слушатель', () => {
    const s = setup()
    s.frame(16); s.frame(16)
    s.doc.subs.visibilitychange(); s.frame(60000); s.frame(16)
    expect(s.lines).toEqual([])
    s.stop(); expect(s.cancelled()).toBe(1); expect(s.doc.subs.visibilitychange).toBeUndefined()
  })
  it('sceneWhat: фаза и что на экране', () => {
    const root = { dataset: { phase: 'listening', mia: 'gone' }, querySelector: sel => (sel === '.dlgSide.is-on' ? {} : null) }
    expect(sceneWhat(root)).toBe('listening мия:gone подсказки'); expect(sceneWhat(null)).toBe('')
  })
})
