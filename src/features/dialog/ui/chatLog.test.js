import { describe, it, expect } from 'vitest'
import { clog, clogReset, chatLogLines, chatJournal, audioLine } from './chatLog.js'

describe('журнал чата финала', () => {
  it('пишет события по порядку и собирает файл', () => {
    clogReset({ id: 'x' })
    clog('dots', 'on'); clog('msg', { n: 1, kind: 'text' })
    const l = chatLogLines()
    expect(l).toHaveLength(3)
    expect(l[1]).toMatch(/dots\s+on$/)
    expect(l[2]).toContain('"kind":"text"')
    const f = chatJournal(new Date('2026-12-21T00:00:00Z'))
    expect(f.name).toBe('pithy-chat-2026-12-21-00-00-00.txt')
    expect(f.text).toContain('ЖУРНАЛ ЧАТА ФИНАЛА')
    expect(f.text).toContain('ЗВУКИ ИНТЕРФЕЙСА')
  })
  it('audioLine: тип аудиосессии и живые контексты страницы; нет API — так и пишет', () => {
    expect(audioLine({ audioSession: { type: 'play-and-record' } })).toBe('сессия play-and-record; контексты: нет контекстов')
    expect(audioLine({})).toContain('нет API')
  })
})
