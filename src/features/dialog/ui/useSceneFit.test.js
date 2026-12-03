import { describe, it, expect } from 'vitest'
import { fitOf, KMAX } from './useSceneFit.js'

const eyes = (H, f) => H / 2 + (0.8 - 0.5) * H * f.k + f.shift
const chin = (H, f) => H / 2 + (0.88 - 0.5) * H * f.k + f.shift

describe('fitOf: посадка сцены', () => {
  it('обычный экран: глаза Мии по центру экрана по вертикали, подбородок над панелью', () => {
    for (const [H, P] of [[812, 280], [844, 290], [700, 260]]) {
      const f = fitOf(H, P)
      expect(Math.abs(eyes(H, f) - H / 2)).toBeLessThan(2)
      expect(chin(H, f)).toBeLessThanOrEqual(H - P - 3)
      expect(f.k).toBeGreaterThan(1.14)
      expect(f.k).toBeLessThanOrEqual(KMAX)
    }
  })
  it('низкий экран: подбородок Мии у верха панели — лицо не под панелью; масштаб не ниже 0,92', () => {
    const H = 560, P = 280, f = fitOf(H, P)
    expect(Math.abs(chin(H, f) - (H - P - 4))).toBeLessThan(2)
    expect(fitOf(420, 220).k).toBe(0.92)
  })
  it('картинки прямо над облачком и не выше верхней строки', () => {
    expect(fitOf(812, 280).cardsTop).toBeGreaterThanOrEqual(48)
    expect(fitOf(638, 250).cardsTop).toBeGreaterThanOrEqual(48)
  })
})
