import { describe, it, expect } from 'vitest'
import { goneDelay, AFTER_TIP_MS } from './miaGone.js'

describe('уход Мии и перевод слова', () => {
  it('плашка слова на экране — не уходит', () => {
    expect(goneDelay({ tipOn: true, now: 100 })).toBe(null)
    expect(goneDelay({ tipOn: true, tipEndAt: 0, now: 99999 })).toBe(null)
  })
  it('слово не нажимали — уходит сразу, как раньше', () => {
    expect(goneDelay({ now: 100 })).toBe(0)
  })
  it('плашка погасла — отсчёт идёт заново от этого мига', () => {
    expect(goneDelay({ tipEndAt: 1000, now: 1000 })).toBe(AFTER_TIP_MS)
    expect(goneDelay({ tipEndAt: 1000, now: 1000 + AFTER_TIP_MS - 500 })).toBe(500)
    expect(goneDelay({ tipEndAt: 1000, now: 1000 + AFTER_TIP_MS + 1 })).toBe(0)
  })
})
