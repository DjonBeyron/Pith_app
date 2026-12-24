import { describe, it, expect } from 'vitest'
import { morphFrom, CAPS } from './plateMorph.js'

describe('morphFrom: подложка перевода', () => {
  it('шире: левый торец стартует правее на разницу, середина — ужатая, стыки совпадают', () => {
    const { dx, scale } = morphFrom(200, 300)
    expect(dx).toBe(100)
    expect(scale * (300 - CAPS)).toBeCloseTo(200 - CAPS)
  })
  it('уже: торец стартует левее, середина растянута; та же ширина — без движения', () => {
    expect(morphFrom(300, 200)).toEqual({ dx: -100, scale: (300 - CAPS) / (200 - CAPS) })
    expect(morphFrom(200, 200)).toEqual({ dx: 0, scale: 1 })
  })
})
