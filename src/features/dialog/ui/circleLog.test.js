import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { circleInfo, circleSample, startCircleLog } from './circleLog.js'

describe('журнал кружка', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('снимок берёт кольцо из времени анимации и не читает стиль узлов', () => {
    const wrap = { dataset: { status: 'playing' }, querySelector: () => { throw new Error('узлы кольца не трогаем') } }
    const doc = { querySelector: () => wrap }
    const s = circleSample(doc, { currentTime: 1.234, duration: 2, paused: false, readyState: 4, src: 'blob:x' }, { p: 0.25, расх: -40 })
    expect(s).toMatchObject({ p: 0.25, расх: -40, статус: 'playing', t: 1.23, dur: 2, paused: false, src: 'blob' })
    expect(circleSample(doc, null, null).p).toBe(null)
  })

  it('сведения о репликах: прогрет ли файл, тишина до первого слова и в хвосте', () => {
    const lines = [{ text: 'привет', audio: 'u1', duration: 2, words: [{ start: 0.2, end: 1.6 }] }, { text: 'пока', audio: 'u2' }, { text: 'без звука' }]
    const info = circleInfo('hi', lines, u => (u === 'u1' ? 'blob:1' : null))
    expect(info.реплики.map(r => r.файл)).toEqual(['blob', 'сеть', 'нет'])
    expect(info.реплики[0]).toMatchObject({ доСлова: 0.2, хвост: 0.4, длит: 2 })
  })

  it('переносит трассу только от тапа по кружку до конца сцены, со временем от тапа и снимками раз в две секунды', () => {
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
    t = 2100; vi.advanceTimersByTime(2000)
    p = 0.1; t = 4100; vi.advanceTimersByTime(2000) // кольцо не сдвинулось
    expect(out[2]).toContain('+2000 снимок')
    expect(out[2]).not.toContain('стоит')
    expect(out[3]).toContain('"стоит":true')
    say('#1 доиграла → onDone(played)', 4500)
    vi.advanceTimersByTime(1600)
    const n = out.length
    say('режиссёр: строка кафе', 9000)
    vi.advanceTimersByTime(3000)
    expect(out.length).toBe(n)
    stop()
    expect(fire).toBe(null)
  })
})
