import { describe, it, expect } from 'vitest'
import { fitOf, KMAX } from './useSceneFit.js'

describe('fitOf: посадка сцены над панелью', () => {
  it('высокий экран: Мия на 30 % крупнее прежних 1,14 (потолок 1,48), сцена сдвинута вверх', () => {
    const f = fitOf(812, 240)
    expect(f.k).toBe(KMAX)
    expect(KMAX).toBeCloseTo(1.14 * 1.3, 1)
    expect(f.shift).toBeLessThan(0)
  })
  it('экран пониже: масштаб меньше (облачко и картинки должны поместиться), не ниже 0,92', () => {
    const f = fitOf(560, 208)
    expect(f.k).toBeGreaterThan(1.14)
    expect(f.k).toBeLessThan(KMAX)
    expect(fitOf(420, 220).k).toBe(0.92)
  })
  it('подбородок Мии у верха панели: лицо над панелью', () => {
    const H = 638, P = 208, f = fitOf(H, P)
    const chin = H / 2 + 0.38 * H * f.k + f.shift
    expect(Math.abs(chin - (H - P - 4))).toBeLessThan(2)
  })
  it('картинки прямо над облачком и не выше верхней строки', () => {
    const f = fitOf(812, 240)
    expect(f.cardsTop).toBeGreaterThanOrEqual(48)
    expect(fitOf(638, 208).cardsTop).toBeGreaterThanOrEqual(48)
  })
  it('чем выше панель, тем выше сцена', () => { expect(fitOf(700, 300).shift).toBeLessThan(fitOf(700, 220).shift) })
})
