import { describe, it, expect } from 'vitest'
import { fixHomophones } from './dialogHeardFix.js'

describe('созвучные слова распознавателя', () => {
  it('«high» → «hi», когда среди ответов хода есть «Hi»', () => {
    expect(fixHomophones('high', ['Hello', 'Hi', 'Hey'])).toBe('hi')
    expect(fixHomophones('hay there', ['Hey'])).toBe('hey there')
  })
  it('не трогает слово, которое само есть в ответах, и ход без подсказок', () => {
    expect(fixHomophones('to go', ['To go, please', 'Two'])).toBe('to go')
    expect(fixHomophones('high', null)).toBe('high')
    expect(fixHomophones('a pizza please', ['A pizza, please'])).toBe('a pizza please')
  })
})
