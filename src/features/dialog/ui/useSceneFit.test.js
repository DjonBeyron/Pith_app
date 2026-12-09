import { describe, it, expect } from 'vitest'
import { fitOf, sideOf, KMAX, COLLAR, HEAD, COUNTER, TAIL, BUB_PX, LOWER, SIDE_MAX } from './useSceneFit.js'

const at = (H, f, frac) => H / 2 + (frac - 0.5) * H * f.k + f.shift

describe('fitOf: посадка сцены', () => {
  it('ошейник Мии — чуть под краем столешницы стойки (ниже на 10 % видимой высоты)', () => {
    for (const [H, P] of [[812, 265], [874, 270], [700, 260], [560, 265]]) {
      const f = fitOf(H, P)
      expect(Math.abs(at(H, f, COLLAR) - (H - P - COUNTER) - LOWER * HEAD * H * f.k)).toBeLessThan(2)
      expect(f.k).toBeLessThanOrEqual(KMAX)
    }
  })
  it('обычный телефон (375×812 и выше, низкая панель ≈ 88 px): потолок масштаба (Мия на 20 % и ещё на 10 % меньше прежних 1,78)', () => {
    expect(fitOf(812, 88).k).toBe(KMAX)
    expect(fitOf(874, 122).k).toBe(KMAX)
    expect(KMAX).toBeCloseTo(1.78 * 0.8 * 0.9, 1)
  })
  it('над головой Мии остаётся место облачку и картинкам под верхней строкой', () => {
    for (const [H, P] of [[812, 265], [700, 260]]) {
      const f = fitOf(H, P), top = at(H, f, COLLAR - HEAD)
      expect(top - TAIL * f.k - BUB_PX - 88).toBeGreaterThanOrEqual(56 - 1)
      expect(f.cardsTop).toBeGreaterThanOrEqual(48)
    }
  })
  it('низкий экран: масштаб не ниже 0,92', () => {
    expect(fitOf(420, 220).k).toBe(0.92)
  })
  it('Мия стоит правее оси: 23 % ширины, но не больше SIDE_MAX', () => {
    expect(sideOf(375)).toBe(86)
    expect(sideOf(320)).toBe(74)
    expect(sideOf(900)).toBe(SIDE_MAX)
  })
})
