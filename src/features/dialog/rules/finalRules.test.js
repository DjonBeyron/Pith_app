import { describe, it, expect } from 'vitest'
import { FINAL_RULES, FINAL_RULES_VERSION, finalRulesText } from './finalRules.js'

describe('свод правил финала', () => {
  it('у каждого правила есть название и текст, названия не повторяются', () => {
    const titles = FINAL_RULES.flatMap(g => g.rules.map(r => r[0]))
    expect(new Set(titles).size).toBe(titles.length)
    for (const g of FINAL_RULES) for (const [t, x] of g.rules) { expect(t.length).toBeGreaterThan(3); expect(x.length).toBeGreaterThan(20) }
  })
  it('текст свода нумерует правила подряд по всем группам', () => {
    const text = finalRulesText()
    const total = FINAL_RULES.reduce((n, g) => n + g.rules.length, 0)
    expect(text).toContain('1. Части фразы, а не фраза целиком')
    expect(text).toContain(`свод v${FINAL_RULES_VERSION}`)
    expect(text).toContain(`${total}. Пройдено новичком`)
  })
})
