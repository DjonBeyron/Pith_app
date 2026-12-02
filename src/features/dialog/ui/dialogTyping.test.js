import { describe, it, expect } from 'vitest'
import { tokensOf, tokenStarts } from './dialogTyping.js'

describe('печать синхронно с голосом', () => {
  it('слова по пробелам, знаки при слове', () => {
    expect(tokensOf('  Hi!  Welcome to Mikafe. ')).toEqual(['Hi!', 'Welcome', 'to', 'Mikafe.'])
    expect(tokensOf('')).toEqual([])
  })
  it('тайминги слов — по одному на слово', () => {
    const w = [{ word: 'Hi', start: 0, end: 0.3 }, { word: 'there', start: 0.42, end: 0.9 }]
    expect(tokenStarts(['Hi!', 'there'], w, 1)).toEqual([0, 420])
  })
  it('число слов не сошлось — поровну по длине слов на всю длительность (с запасом 8 %)', () => {
    const starts = tokenStarts(['aaaa', 'bbbb'], [{ start: 0 }], 2)
    expect(starts[0]).toBe(0)
    expect(starts[1]).toBeGreaterThan(800)
    expect(starts[1]).toBeLessThan(1000)
  })
  it('нет таймингов и длительности — null (показать сразу)', () => {
    expect(tokenStarts(['a', 'b'], null, null)).toBeNull()
    expect(tokenStarts([], null, 1)).toEqual([])
  })
})
