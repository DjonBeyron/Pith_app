import { describe, it, expect } from 'vitest'
import { pizzaReady } from './pizzaReady.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'

const T = MIKAFE_PARTS.turns
describe('pizzaReady', () => {
  it('коробки нет до конца хода вкуса, есть с десерта', () => {
    for (const id of ['hello', 'order', 'size', 'taste']) expect(pizzaReady(T, id)).toBe(false)
    for (const id of ['dessert', 'bye', 'end']) expect(pizzaReady(T, id)).toBe(true)
  })
  it('диалог закончен — коробка есть; в диалоге без выбора пиццы — нет', () => {
    expect(pizzaReady(T, 'taste', true)).toBe(true)
    expect(pizzaReady([{ id: 'a' }, { id: 'b' }], 'b')).toBe(false)
  })
})
