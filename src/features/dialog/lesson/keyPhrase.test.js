import { describe, it, expect } from 'vitest'
import { splitKey, keyMask } from './keyPhrase.js'

describe('ключевая фраза', () => {
  it('режет текст на обычные и ключевые куски без потерь', () => {
    const parts = splitKey("Sorry, I'm trying to eat less pizza.", "I'm trying to")
    expect(parts).toEqual([{ text: 'Sorry, ', key: false }, { text: "I'm trying to", key: true }, { text: ' eat less pizza.', key: false }])
    expect(parts.map(p => p.text).join('')).toBe("Sorry, I'm trying to eat less pizza.")
  })
  it('без учёта регистра и вида апострофа, сохраняет написание текста', () => {
    expect(splitKey('I’M TRYING TO save', "I'm trying to")).toEqual([{ text: 'I’M TRYING TO', key: true }, { text: ' save', key: false }])
    expect(splitKey("i'm trying to go", 'I’m trying to')[0]).toEqual({ text: "i'm trying to", key: true })
  })
  it('нет фразы или нет совпадения — один обычный кусок', () => {
    expect(splitKey('Hello', '')).toEqual([{ text: 'Hello', key: false }])
    expect(splitKey('Hello', undefined)).toEqual([{ text: 'Hello', key: false }])
    expect(splitKey('Hello there', "I'm trying to")).toEqual([{ text: 'Hello there', key: false }])
  })
  it('несколько вхождений', () => {
    expect(splitKey('a b a', 'a').filter(p => p.key)).toHaveLength(2)
  })
  it('слова сверху: маска по словам, знаки препинания не мешают', () => {
    const tokens = ['Sorry,', "I’m", 'trying', 'to,', 'eat']
    expect(keyMask(tokens, "I'm trying to")).toEqual([false, true, true, true, false])
    expect(keyMask(tokens, '')).toEqual([false, false, false, false, false])
    expect(keyMask(['I', 'am'], "I'm trying to")).toEqual([false, false])
  })
})
