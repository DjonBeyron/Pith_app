import { describe, it, expect } from 'vitest'
import { wordTipOf } from './wordTip.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'

describe('тап по слову Мии', () => {
  it('переводится нажатое слово, знаки по краям срезаны', () => {
    expect(wordTipOf(MIKAFE_PARTS, 'large? ')).toEqual({ word: 'large', text: 'large — большая' })
  })
  it('сохранённая копия «Микафе» без словарика берёт его из кода; нет перевода — ничего', () => {
    expect(wordTipOf({ id: MIKAFE_PARTS.id, turns: MIKAFE_PARTS.turns }, 'Small')?.text).toBe('Small — маленькая')
    expect(wordTipOf({ id: MIKAFE_PARTS.id, turns: [{ id: 'hello' }, { id: 'tea' }] }, 'Small')).toBe(null) // тот же id, но ходы свои — чужой словарик не подставляется
    expect(wordTipOf({ id: 'x' }, 'Small')).toBe(null)
    expect(wordTipOf(MIKAFE_PARTS, '…')).toBe(null)
  })
})
