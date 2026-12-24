import { describe, it, expect } from 'vitest'
import { typingMs, gapMs, restMs, beforeDotsMs, PAUSE_MS, TYPING_MS, FIRST_TYPING_MS, AFTER_REPORT_MS, PANEL_MS } from './dialogChatPace.js'

describe('темп чата финала — правила чата урока', () => {
  it('точки одной длины для любого сообщения, у первого — 1,5 с, у ответа ученика их нет', () => {
    for (const kind of ['text', 'voice', 'circle', 'report', 'rules', 'go']) expect(typingMs({ kind })).toBe(TYPING_MS)
    expect(typingMs({ kind: 'circle' }, true)).toBe(FIRST_TYPING_MS)
    expect(FIRST_TYPING_MS).toBe(1500)
    expect(typingMs({ kind: 'me' })).toBe(0)
    expect(PANEL_MS).toBe(TYPING_MS)
  })
  it('тишины перед точками нет, кроме сообщений с pause; после «картинки»-итога кружок приходит ровно через 4 с', () => {
    expect(gapMs({ kind: 'text' }, { kind: 'text' })).toBe(0)
    expect(gapMs({ kind: 'report' }, { kind: 'voice' })).toBe(0)
    const circle = { kind: 'circle' }
    expect(gapMs(circle, { kind: 'report' }) + typingMs(circle)).toBe(AFTER_REPORT_MS)
    expect(AFTER_REPORT_MS).toBe(4000)
  })
  it('тишина перед билетом и звёздами — 1,5 с от прошлого сообщения, потом обычные точки; перезапуск таймера её не удлиняет', () => {
    const m = { kind: 'text', pause: PAUSE_MS }
    expect(gapMs(m, { kind: 'text' })).toBe(1500)
    expect(typingMs(m)).toBe(TYPING_MS)
    expect(beforeDotsMs(1500, 0)).toBe(1500)
    expect(beforeDotsMs(1500, 600)).toBe(900)
    expect(beforeDotsMs(1500, 600, true)).toBe(0)
  })
  it('точки уже шли (ждали итог) — сообщение не ждёт лишнего', () => {
    expect(restMs(1400, 0)).toBe(1400)
    expect(restMs(1400, 900)).toBe(500)
    expect(restMs(1400, 5000)).toBe(0)
  })
})
