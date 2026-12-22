import { describe, it, expect } from 'vitest'
import { splitModuleWords, isAgree, wordSet } from './dialogHintWords.js'

const W = ["I'm", 'trying', 'to', 'please', 'both']
describe('слова модуля в подсказках', () => {
  it('«Both, please» — оба слова модуля, пробел сохранён', () => {
    expect(splitModuleWords('Both, please', W)).toEqual([{ t: 'Both,', mod: true }, { t: ' ', space: true }, { t: 'please', mod: true }])
  })
  it('«I\'m trying to…» — все три; «… save money» — ни одного; регистр и кривой апостроф не мешают', () => {
    expect(splitModuleWords("I'm trying to…", W).filter(x => !x.space).every(x => x.mod)).toBe(true)
    expect(splitModuleWords('… save money', W).some(x => x.mod)).toBe(false)
    expect(splitModuleWords('I’M TRYING', W).filter(x => !x.space).map(x => x.mod)).toEqual([true, true])
  })
  it('склейка частей даёт исходный текст; пустой список слов — ничего не зелёное', () => {
    const t = 'A pizza,  please!'
    expect(splitModuleWords(t, W).map(x => x.t).join('')).toBe(t)
    expect(splitModuleWords(t, []).some(x => x.mod)).toBe(false)
    expect(wordSet(['I\'m trying to', 'both']).has('trying')).toBe(true)
  })
  it('ответ согласия: Yes / Sure / Okay в начале; обычные фразы — нет', () => {
    for (const t of ['Yes, please', 'Sure, a cola', 'Okay, a salad', 'Yes, a coffee']) expect(isAgree({ text: t })).toBe(true)
    for (const t of ['A pizza, please', 'Large, please', 'Both, please', "I'm trying to…", 'No, thanks']) expect(isAgree({ text: t })).toBe(false)
    expect(isAgree({ text: 'Fine', agree: true })).toBe(true)
  })
})
