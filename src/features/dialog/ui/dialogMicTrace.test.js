import { describe, it, expect } from 'vitest'
import { micTrace, withFirstTail, FIRST_TAIL_MS } from './dialogMicTrace.js'

describe('путь звука записи в журнале сцены', () => {
  it('данные хода получают длинный хвост тишины (меньше 1 с — второго правила конца речи Vosk) и свой журнал; остальное не тронуто', () => {
    const d = withFirstTail({ phrase: 'hi', grammar: ['hi'], autoStopMs: 2500 })
    expect(d).toMatchObject({ phrase: 'hi', grammar: ['hi'], autoStopMs: 2500, firstTailMs: FIRST_TAIL_MS })
    expect(FIRST_TAIL_MS).toBeGreaterThan(500); expect(FIRST_TAIL_MS).toBeLessThan(1000)
    expect(typeof d.trace).toBe('function')
  })
  it('строки пишутся как mic {"vosk":…}; больше max — молчит, но итог пишется всегда', () => {
    const out = [], tr = micTrace({ log: (k, d) => out.push([k, d]), max: 3 })
    tr('audio', { ms: 64 }); tr('gate', { ms: 300, open: false }); tr('gate', { ms: 1700, open: true }); tr('gate', { ms: 2100, open: false }); tr('result', { ms: 2600, text: 'hi' })
    expect(out.map(x => x[1].vosk)).toEqual(['audio', 'gate', 'gate', 'result'])
    expect(out[0]).toEqual(['mic', { vosk: 'audio', ms: 64 }]); expect(out[2][1].cut).toBeTruthy()
  })
})
