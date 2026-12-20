import { describe, it, expect } from 'vitest'
import { boughtOf } from './dialogBought.js'
import { MIKAFE_PARTS as D } from './mikafeParts.js'

describe('boughtOf — покупки сверх просьбы Пита', () => {
  it('по принятым ответам с пометкой buy, в порядке покупки, без повторов', () => {
    expect(boughtOf(D, ['hi', 'pizza', 'dessert-yes', 'salad-less', 'coffee-yes', 'coffee-yes'])).toEqual([{ key: 'cake', ru: 'торт' }, { key: 'coffee', ru: 'кофе' }])
    expect(boughtOf(D, ['hi', 'pizza', 'dessert-sugar'])).toEqual([]); expect(boughtOf(D, null)).toEqual([])
  })
})
