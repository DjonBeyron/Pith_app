import { describe, it, expect } from 'vitest'
import { typingMs, gapMs, restMs, beforeDotsMs, readMs, dotsMs, READ_MAX_MS, TYPING_MS, FIRST_TYPING_MS, AFTER_REPORT_MS } from './dialogChatPace.js'

describe('темп чата финала — правила чата урока', () => {
  it('точки одной длины для любого сообщения, у первого — 1,5 с, у ответа ученика их нет', () => {
    for (const kind of ['text', 'voice', 'circle', 'report', 'rules', 'go']) expect(typingMs({ kind })).toBe(TYPING_MS)
    expect(typingMs({ kind: 'circle' }, true)).toBe(FIRST_TYPING_MS)
    expect(FIRST_TYPING_MS).toBe(1500)
    expect(typingMs({ kind: 'me' })).toBe(0)
  })
  it('тишины перед точками нет; после «картинки»-итога кружок приходит ровно через 4 с', () => {
    expect(gapMs({ kind: 'text' }, { kind: 'text' })).toBe(0)
    expect(gapMs({ kind: 'report' }, { kind: 'voice' })).toBe(0)
    const circle = { kind: 'circle' }
    expect(gapMs(circle, { kind: 'report' }) + typingMs(circle)).toBe(AFTER_REPORT_MS)
    expect(AFTER_REPORT_MS).toBe(4000)
  })
  it('чтение: слова и числа, длинное слово за полтора, эмодзи и знаки не в счёт', () => {
    expect(readMs('раз, два — три!')).toBe(840)
    expect(readMs('достаточно 2 🎟 ⭐ …')).toBe(700)
    expect(readMs('')).toBe(0)
  })
  it('после текста точки держатся чтение + 20 %, в пределах от обычных до потолка; после остального — обычные', () => {
    const text = 'В общем, нужно сгонять в кафе и заказать мне большую пиццу с двумя начинками'
    expect(dotsMs({ kind: 'text', text })).toBe(5040)
    expect(typingMs({ kind: 'text' }, false, { kind: 'text', text })).toBe(5040)
    expect(dotsMs({ kind: 'text', text: 'привет' })).toBe(TYPING_MS)
    expect(dotsMs({ kind: 'text', text: 'слово '.repeat(60) })).toBe(READ_MAX_MS)
    for (const kind of ['circle', 'voice', 'report', 'me']) expect(dotsMs({ kind, text })).toBe(TYPING_MS)
    expect(typingMs({ kind: 'circle' }, true, { kind: 'text', text })).toBe(FIRST_TYPING_MS)
    expect(beforeDotsMs(2600, 600)).toBe(2000)
    expect(beforeDotsMs(2600, 600, true)).toBe(0)
  })
  it('точки уже шли (ждали итог) — сообщение не ждёт лишнего', () => {
    expect(restMs(1400, 0)).toBe(1400)
    expect(restMs(1400, 900)).toBe(500)
    expect(restMs(1400, 5000)).toBe(0)
  })
})
