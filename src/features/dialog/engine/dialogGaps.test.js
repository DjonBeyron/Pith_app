import { describe, it, expect } from 'vitest'
import { missedWords } from './dialogGaps.js'

const miss = (intent, heard) => (missedWords(intent, heard) ?? []).filter(x => x.miss).map(x => x.w)

describe('missedWords: какие слова эталона не прозвучали', () => {
  const pizza = { ideal: 'A pizza, please', also: ['One pizza, please'] }
  it('пропущен артикль и слово', () => {
    expect(miss({ ideal: 'A pizza, please' }, 'pizza please')).toEqual(['A'])
    expect(miss({ ideal: 'A pizza, please' }, 'a pizza')).toEqual(['please'])
  })
  it('пропущены слова в длинной фразе, I\'m читается как «I am»', () => {
    const it = { ideal: "No thanks, I'm trying to save money" }
    expect(miss(it, 'no thanks trying save money')).toEqual(["I'm", 'to'])
    expect(miss(it, 'no thanks am trying to save money')).toEqual([])
  })
  it('слово эталона возвращается как написано, порядок сохранён', () => {
    expect(missedWords({ ideal: 'A pizza, please' }, 'pizza please').map(x => x.w)).toEqual(['A', 'pizza,', 'please'])
  })
  it('регистр, пунктуация и апостроф не важны', () => {
    expect(missedWords({ ideal: "No thanks, I'm good" }, 'NO, thanks! I’m good.')).toBeNull()
  })
  it('есть другая форма — берём ближайшую: «one pizza please» не «пропустил A»', () => {
    expect(missedWords(pizza, 'one pizza please')).toBeNull()
    expect(miss(pizza, 'one pizza')).toEqual(['please'])
  })
  it('сказано всё — null; нет эталона или тишина — null', () => {
    expect(missedWords(pizza, 'a pizza please')).toBeNull()
    expect(missedWords({}, 'hello')).toBeNull()
    expect(missedWords(pizza, '')).toBeNull()
  })
  it('сказанное далеко от эталона (ответ-подстановка) — не сравниваем', () => {
    expect(missedWords({ ideal: "No thanks, I'm trying to save money" }, 'no thanks my cat is sick')).toBeNull()
  })
})
