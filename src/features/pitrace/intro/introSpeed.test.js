import { describe, it, expect } from 'vitest'
import { sprintWords, catchWords, SPEED_STEP, INTRO_SPEED } from '../raceWords.js'

// Игра-знакомство: пилюли не разгоняются (журнал владельца v3.3.621: к 8-му слову ×1,41 — на ответ оставалось ≈ 2 с, «не знаю» не успевало).
// Обычная игра разгоняется как раньше: +5 % на каждую пилюлю.
const list = n => Array.from({ length: n }, (_, i) => ({ text: `word${i}`, translation: `слово${i}`, level: 1 + (i % 4) }))
const plan = (n, intro) => ({ seed: 's', words: list(n), chunks: [], ...(intro ? { intro: true } : {}) })

describe('скорость пилюль: знакомство ровное, обычная игра разгоняется', () => {
  it('знакомство: у всех слов обоих проходов скорость INTRO_SPEED — и при 8 словах, и при 15', () => {
    for (const n of [8, 15]) {
      const a = sprintWords(plan(n, true)), b = catchWords(plan(n, true), a)
      expect(a).toHaveLength(n); expect(b).toHaveLength(n)
      for (const w of [...a, ...b]) expect(w.speed).toBe(INTRO_SPEED)
    }
    expect(INTRO_SPEED).toBe(1)
  })
  it('страж: обычная игра — прежний разгон SPEED_STEP ** idx в обоих проходах', () => {
    const a = sprintWords(plan(8, false)), b = catchWords(plan(8, false), a)
    a.forEach(w => expect(w.speed).toBe(+(SPEED_STEP ** w.idx).toFixed(4)))
    b.forEach(w => expect(w.speed).toBe(+(SPEED_STEP ** w.idx).toFixed(4)))
    expect(SPEED_STEP).toBe(1.05); expect(Math.max(...a.map(w => w.speed))).toBeGreaterThan(1.3)
  })
})
