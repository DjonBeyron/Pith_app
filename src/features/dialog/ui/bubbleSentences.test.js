import { describe, it, expect } from 'vitest'
import { sentencesOf, splitSentenceText } from './bubbleSentences.js'

describe('предложения в облачке Мии', () => {
  it('два предложения и одно', () => {
    expect(sentencesOf(['Good', 'choice!', 'Small', 'or', 'large?'])).toEqual([[0, 1], [2, 3, 4]])
    expect(sentencesOf(['Hi!', 'Welcome', 'to', 'Mikafe.'])).toEqual([[0], [1, 2, 3]])
    expect(sentencesOf(['Okay,', 'okay'])).toEqual([[0, 1]])
    expect(sentencesOf([])).toEqual([])
  })
  it('перевод делится так же, текст не теряется', () => {
    expect(splitSentenceText('Вот, держите! До скорой встречи!')).toEqual(['Вот, держите!', 'До скорой встречи!'])
    expect(splitSentenceText('')).toEqual([])
  })
})
