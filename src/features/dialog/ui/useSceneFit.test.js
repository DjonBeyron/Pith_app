import { describe, it, expect } from 'vitest'
import { fitOf } from './useSceneFit.js'

describe('fitOf: посадка сцены над панелью', () => {
  it('большой экран: масштаб максимальный, сцена сдвинута вверх на панель', () => {
    const f = fitOf(812, 260)
    expect(f.k).toBe(1.14)
    expect(f.shift).toBeLessThan(0)
  })
  it('маленький экран: масштаб меньше (не ниже 0,92), лапы всё равно у верха панели', () => {
    const f = fitOf(560, 226)
    expect(f.k).toBeLessThan(1.14)
    expect(f.k).toBeGreaterThanOrEqual(0.92)
    // положение лап после сдвига ≈ верх панели
    const paws = 560 / 2 + 0.42 * 560 * f.k + f.shift
    expect(Math.abs(paws - (560 - 226 - 6))).toBeLessThan(2)
  })
  it('предел: очень низкий экран — масштаб 0,92', () => { expect(fitOf(420, 226).k).toBe(0.92) })
  it('чем выше панель, тем выше сцена', () => { expect(fitOf(700, 300).shift).toBeLessThan(fitOf(700, 220).shift) })
})
