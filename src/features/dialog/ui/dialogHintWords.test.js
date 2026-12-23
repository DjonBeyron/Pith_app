import { describe, it, expect } from 'vitest'
import { splitWords, isAgree } from './dialogHintWords.js'

describe('слова и согласие в подсказках', () => {
  it('слова и пробелы по порядку, склейка даёт исходный текст', () => {
    const t = 'A pizza,  please!'
    expect(splitWords(t).map(x => x.t).join('')).toBe(t)
    expect(splitWords('Both, please')).toEqual([{ t: 'Both,', space: false }, { t: ' ', space: true }, { t: 'please', space: false }])
  })
  it('ответ согласия: Yes / Sure / Okay в начале; обычные фразы — нет', () => {
    for (const t of ['Yes, please', 'Sure, a cola', 'Okay, a salad', 'Yes, a coffee']) expect(isAgree({ text: t })).toBe(true)
    for (const t of ['A pizza, please', 'Large, please', 'Both, please', "I'm trying to…", 'No, thanks']) expect(isAgree({ text: t })).toBe(false)
    expect(isAgree({ text: 'Fine', agree: true })).toBe(true)
  })
})
