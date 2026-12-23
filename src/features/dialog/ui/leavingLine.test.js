import { describe, it, expect } from 'vitest'
import { stepLine, bubbleTr } from './leavingLine.js'

describe('уходящее облачко Мии', () => {
  it('уходит реплика, стоявшая на экране, даже если ответ пришёл двумя репликами', () => {
    let k = { key: 1, line: { text: 'Cheese or pepperoni?' }, prev: null }
    k = stepLine(k, 2, { text: 'Good choice!' })
    expect(k.prev.text).toBe('Cheese or pepperoni?')
    expect(stepLine(k, 2, k.line)).toBe(k)
  })
  it('перевод держится за своей репликой: смена попытки его не сворачивает, новая реплика — закрытая', () => {
    expect(bubbleTr('0-3', 3)).toBe(true)
    expect(bubbleTr('0-3', 4)).toBe(false)
    expect(bubbleTr('12-13', 3)).toBe(false)
    expect(bubbleTr('', 1)).toBe(false)
  })
})
