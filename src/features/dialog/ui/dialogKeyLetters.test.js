import { describe, it, expect } from 'vitest'
import { keyLetters } from './dialogKeyLetters.js'
import { keyboardModel } from '../../../shared/lib/typeWordKeys.js'

const lit = word => keyboardModel(word).rows.flat().filter(k => k.lit).map(k => k.ch).sort().join('')

describe('keyLetters: буквы клавиатуры ответа текстом', () => {
  it('горит сумма букв всех подсказок, знаки препинания и регистр не в счёт', () => {
    expect(lit(keyLetters(['Hi!', "I'd like a pizza, please.", 'Yes?']))).toBe('adehiklpsyz')
  })
  it('пробел есть всегда, отдельных клавиш под знаки нет (три ряда букв)', () => {
    const m = keyboardModel(keyLetters(["It's… OK!"]))
    expect(m.space).toBe(true)
    expect(m.lastExtra).toBe(0)
  })
  it('подсказок нет — горят все буквы', () => {
    expect(lit(keyLetters([]))).toHaveLength(26)
    expect(lit(keyLetters(null))).toHaveLength(26)
  })
})
