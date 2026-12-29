import { describe, it, expect } from 'vitest'
import { difficultyHint, difficultyMissing, difficultyMissingSummary } from './difficultyHint.js'

// Подсказка рядом с чипом «Сложность»: сколько голосов и что важнее
describe('difficultyHint', () => {
  it('голосов нет — действует выбор админа', () => {
    expect(difficultyHint(0, null, null)).toBe('голосов нет: действует выбор админа')
  })
  it('мало голосов — сколько из скольких, пока действует выбор админа', () => {
    expect(difficultyHint(3, 2, 1)).toBe('голосов 3 из 5: пока действует выбор админа')
  })
  it('голосов от порога — число, медиана и что голоса важнее; выбор админа упомянут, если он есть', () => {
    expect(difficultyHint(5, 3, null)).toBe('голоса: 5, медиана 3 (сложная) — голоса важнее выбора админа')
    expect(difficultyHint(12, 2, 1)).toBe('голоса: 12, медиана 2 (средняя) — голоса важнее выбора админа, он сейчас 1')
  })
})

describe('difficultyMissing — сигнал админу «сложность не назначена»', () => {
  it('нет выбора админа и мало голосов — не назначена', () => {
    expect(difficultyMissing({ difficulty_admin: null, difficulty_votes: 2, difficulty: 3 })).toBe(true)
    expect(difficultyMissing({})).toBe(true)
  })
  it('выбор админа или достаточно голосов — назначена; про-модуль не считается', () => {
    expect(difficultyMissing({ difficulty_admin: 2 })).toBe(false)
    expect(difficultyMissing({ difficulty_votes: 5, difficulty: 1 })).toBe(false)
    expect(difficultyMissing({ is_pro: true })).toBe(false)
  })
  it('сводка считает все и отдельно те, что в ленте; всё назначено — сводки нет', () => {
    const rows = [{ published: true }, { published: true, preview_only: true }, { difficulty_admin: 1, published: true }, { is_pro: true }]
    expect(difficultyMissingSummary(rows)).toContain('у 2 фраз (из них в ленте: 1)')
    expect(difficultyMissingSummary([{ difficulty_admin: 3 }])).toBe(null)
    expect(difficultyMissingSummary(null)).toBe(null)
  })
})
