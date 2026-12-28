import { describe, it, expect } from 'vitest'
import { pizzaReady, isFarewell } from './pizzaReady.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'

const T = MIKAFE_PARTS.turns
const OLD = { id: MIKAFE_PARTS.id, turns: T } // сохранённая копия образца без scene.pickup
describe('pizzaReady', () => {
  it('коробки нет, пока идёт заказ и пока Мия не заговорила прощальную реплику', () => {
    expect(pizzaReady(OLD, false)).toBe(false)
    expect(pizzaReady(OLD, true)).toBe(true)
  })
  it('прощальная реплика — вопрос закрывающего хода; реакция на прошлый ответ и уточнения — нет', () => {
    for (const id of ['bye', 'bye-more']) {
      expect(isFarewell(T, id, { kind: 'ask' })).toBe(true)
      for (const kind of ['react', 'side', 'confirm']) expect(isFarewell(T, id, { kind })).toBe(false)
    }
    for (const id of ['hello', 'order', 'size', 'taste', 'dessert']) expect(isFarewell(T, id, { kind: 'ask' })).toBe(false)
  })
  it('диалог закончен — коробка есть; у чужого финала без scene.pickup коробки нет, даже с ходами про еду', () => {
    expect(pizzaReady(OLD, false, true)).toBe(true)
    expect(pizzaReady({ id: 'cafe-lunch', turns: T }, true, true)).toBe(false)
    expect(pizzaReady({ id: 'cafe-lunch', turns: T, scene: { pickup: 'pizzaBox' } }, true, true)).toBe(true)
    expect(pizzaReady({ turns: [{ id: 'a' }, { id: 'b' }] }, true, true)).toBe(false)
  })
})
