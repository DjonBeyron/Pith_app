import { describe, it, expect, beforeEach } from 'vitest'
import { dlog, dlogReset, dialogJournal, dialogLogLines, MAX_LINES } from './dialogLog.js'

describe('dialogLog', () => {
  beforeEach(() => dlogReset({ id: 'mikafe-pizza', seed: 3 }))
  it('первая строка — старт с данными диалога, дальше события со временем и меткой', () => {
    dlog('you', { text: 'a pizza please', kind: 'intent' })
    dlog('mic', 'phase idle→run')
    const l = dialogLogLines()
    expect(l[0]).toMatch(/ms\s+start\s+{"id":"mikafe-pizza","seed":3}/)
    expect(l[1]).toMatch(/you\s+{"text":"a pizza please","kind":"intent"}/)
    expect(l[2]).toMatch(/mic\s+phase idle→run/)
  })
  it('файл журнала: имя с временем, шапка (версия, диалог, устройство) и строки', () => {
    dlog('say', 'npc ask: Hi!')
    const f = dialogJournal(new Date('2026-12-01T10:20:30Z'))
    expect(f.name).toBe('pithy-dialog-2026-12-01-10-20-30.txt')
    expect(f.text).toMatch(/журнал финала-диалога, v\d+\.\d+\.\d+/)
    expect(f.text).toContain('"id":"mikafe-pizza"')
    expect(f.text).toContain('npc ask: Hi!')
  })
  it('кольцо: старые строки вытесняются, не больше MAX_LINES', () => {
    for (let i = 0; i < MAX_LINES + 50; i++) dlog('x', String(i))
    const l = dialogLogLines()
    expect(l).toHaveLength(MAX_LINES)
    expect(l.at(-1)).toMatch(/ x\s+\d+$/)
  })
  it('несериализуемое значение не роняет журнал', () => {
    const a = {}; a.self = a
    expect(() => dlog('x', a)).not.toThrow()
  })
  it('новый заход чистит журнал', () => {
    dlog('x', 'old')
    dlogReset({ id: 'other' })
    expect(dialogLogLines()).toHaveLength(1)
  })
})
