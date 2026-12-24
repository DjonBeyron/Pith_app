import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { circleInfo, ringValueOf, startCircleLog } from './circleLog.js'

const arc = t => ({ t })
const ring = (r, l) => ({ querySelector: s => (s.includes('"r"') ? arc(r) : arc(l)) })
const css = el => ({ transform: el.t })
const rot = deg => { const a = deg * Math.PI / 180; return `matrix(${Math.cos(a)}, ${Math.sin(a)}, ${-Math.sin(a)}, ${Math.cos(a)}, 0, 0)` }

describe('журнал кружка', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('доля кольца читается из фактического поворота дуг', () => {
    expect(ringValueOf(ring('none', 'none'), css)).toBe(0)
    expect(ringValueOf(ring(rot(90), 'none'), css)).toBe(0.25)
    expect(ringValueOf(ring(rot(180), rot(90)), css)).toBe(0.75)
    expect(ringValueOf(ring(rot(180), rot(180)), css)).toBe(1)
    expect(ringValueOf(null, css)).toBe(null)
  })

  it('сведения о репликах: прогрет ли файл, тишина до первого слова и в хвосте', () => {
    const lines = [{ text: 'привет', audio: 'u1', duration: 2, words: [{ start: 0.2, end: 1.6 }] }, { text: 'пока', audio: 'u2' }, { text: 'без звука' }]
    const info = circleInfo('hi', lines, u => (u === 'u1' ? 'blob:1' : null))
    expect(info.реплики.map(r => r.файл)).toEqual(['blob', 'сеть', 'нет'])
    expect(info.реплики[0]).toMatchObject({ доСлова: 0.2, хвост: 0.4, длит: 2 })
  })

  it('переносит трассу только от тапа по кружку до конца сцены, со временем от тапа и снимками раз в секунду', () => {
    const out = []
    let fire = null, last = '', t = 0, p = 0.1
    const stop = startCircleLog({
      log: (k, d) => out.push(`${k} ${d}`), subscribe: fn => { fire = fn; return () => { fire = null } }, lastLine: () => last,
      sample: () => ({ p, статус: 'playing' }), now: () => t,
    })
    const say = (line, at) => { t = at; last = `[1.00] ${line}`; fire() }
    say('режиссёр: чужая строка до тапа', 0)
    expect(out).toEqual([])
    say('#1 тап (первый) → раскрыть: 200→340 px', 100)
    say('файл «привет»: зазвучал через 80 мс', 480)
    expect(out).toEqual(['circ +0 #1 тап (первый) → раскрыть: 200→340 px', 'circ +380 файл «привет»: зазвучал через 80 мс'])
    t = 1100; vi.advanceTimersByTime(1000)
    p = 0.1; t = 2100; vi.advanceTimersByTime(1000) // кольцо не сдвинулось
    expect(out[2]).toContain('+1000 снимок')
    expect(out[2]).not.toContain('стоит')
    expect(out[3]).toContain('"стоит":true')
    say('#1 доиграла → onDone(played)', 2500)
    vi.advanceTimersByTime(1600)
    const n = out.length
    say('режиссёр: строка кафе', 9000)
    vi.advanceTimersByTime(3000)
    expect(out.length).toBe(n)
    stop()
    expect(fire).toBe(null)
  })
})
