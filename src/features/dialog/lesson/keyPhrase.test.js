import { describe, it, expect } from 'vitest'
import { splitKey, keyMask, modulePhrases } from './keyPhrase.js'
import { lessonOf } from './lessonScript.js'
import { planMarks, markKey } from './markPlan.js'
import { MIKAFE_LESSON } from './mikafeLesson.js'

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

describe('фраза модуля зелёная в каждом примере', () => {
  const lesson = lessonOf({ lesson: MIKAFE_LESSON, target: { phrase: "I'm trying to please both" } }), plan = planMarks(lesson)
  const texts = lesson.steps.flatMap(s => [s.ask && !s.ask.hidden ? s.ask.text : '', ...s.pills.map(p => p.en), s.reply?.text ?? '']).filter(t => /trying to/i.test(t))
  it('все примеры репетиции с «I\'m trying to»: выделена именно она, и в переводе — её слова', () => {
    expect(texts.length).toBeGreaterThanOrEqual(9)
    for (const t of texts) expect(plan.get(markKey(t))?.[0], t).toBe("I'm trying to")
    expect(plan.get(markKey("I'm trying to save money"))[1]).toBe('я стараюсь')
  })
  it('фраза берётся из данных финала: без ключа урока — из целевой фразы и её частей; апостроф, регистр, «I am»', () => {
    expect(modulePhrases('', { parts: ["I’m trying to", 'both'] })).toEqual(["i am trying to", "i'm trying to", 'both'])
    const l = { phrases: modulePhrases('', { parts: ["I'm trying to"] }), steps: [{ pairs: [], pills: [{ en: 'I am trying to rest' }, { en: 'I’M TRYING TO' }], ask: null }] }
    const p = planMarks(l)
    expect(p.get(markKey('I am trying to rest'))[0]).toBe('i am trying to')
    expect(p.get(markKey('I’M TRYING TO'))[0]).toBe("i'm trying to")
    expect(modulePhrases('', undefined)).toEqual([])
  })
})
