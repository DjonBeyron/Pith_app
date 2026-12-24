import { describe, it, expect } from 'vitest'
import { phrasesLabel } from './phrasesLabel.js'

describe('phrasesLabel', () => {
  it('склоняет по числу', () => {
    expect([1, 2, 5, 11, 12, 21, 24].map(phrasesLabel)).toEqual(['1 фраза', '2 фразы', '5 фраз', '11 фраз', '12 фраз', '21 фраза', '24 фразы'])
  })
})
