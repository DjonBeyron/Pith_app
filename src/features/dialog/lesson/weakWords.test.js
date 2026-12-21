import { describe, it, expect } from 'vitest'
import { weakWordsOf } from './weakWords.js'

describe('слабые слова из «Моей памяти»', () => {
  it('берёт неокрепшие: без закрепления и с шагом ниже 3', () => {
    expect(weakWordsOf([{ word: 'Cheese', step: 1 }, { word: 'pizza', step: 3 }, { word: 'salad', step: 0, settled_on: '2026-12-01' }, { word: 'cheese', step: 2 }, { step: 0 }])).toEqual(['cheese'])
  })
  it('пусто и мусор — пустой список', () => { expect(weakWordsOf(null)).toEqual([]) })
})
