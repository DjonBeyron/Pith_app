import { describe, it, expect } from 'vitest'
import { tokensOf, tokenStarts, alignStarts, shownAt } from './dialogTyping.js'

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
  it('v3.3.475: слов у озвучки другое число (распознаватель разбил «Mikafe») — слова экрана идут по буквам вдоль настоящих таймингов, пауза сохраняется', () => {
    const words = [{ word: 'Hi', start: 0.1, end: 0.4 }, { word: 'welcome', start: 1.5, end: 2 }, { word: 'to', start: 2, end: 2.2 }, { word: 'Mi', start: 2.3, end: 2.5 }, { word: 'kafe', start: 2.5, end: 3 }]
    const st = tokenStarts(['Hi!', 'Welcome', 'to', 'Mikafe.'], words, 3.2)
    expect(st).toEqual([100, 1500, 2000, 2300]) // «Welcome» ждёт паузу после «Hi», а не идёт равномерно
    expect(alignStarts(['Hi!'], [])).toBe(null)
    expect(alignStarts(['a', 'b'], [{ word: 'ab', start: 1, end: 2 }])).toEqual([1000, 1500])
  })

  it('v3.3.475: сколько слов прозвучало к моменту звука', () => {
    expect(shownAt([100, 1500, 2000], 0)).toBe(0); expect(shownAt([100, 1500, 2000], 70)).toBe(1); expect(shownAt([100, 1500, 2000], 1990)).toBe(3)
  })
})
