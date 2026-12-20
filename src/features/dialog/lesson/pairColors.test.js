import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { pairsOf, pairColor, markText, tokenPairs } from './pairColors.js'

describe('цветные пары слов', () => {
  it('формат: список [en, ru], пустые и кривые отбрасываются; урок отдаёт пары шагу, ask и пилюлям', () => {
    expect(pairsOf([['large', 'большую'], ['x'], 'y', ['', 'z'], [' both ', ' обе ']])).toEqual([['large', 'большую'], ['both', 'обе']])
    expect(pairsOf(undefined)).toEqual([])
    const l = lessonOf({ lesson: MIKAFE_LESSON })
    expect(l.steps.find(s => s.id === 'size').pairs).toEqual([['small', 'маленькую'], ['large', 'большую'], ['please', 'пожалуйста'], ['for you', 'вам']])
    const b = lessonBeats(l).filter(x => x.step === 'size')
    expect(b.find(x => x.t === 'ask').pairs).toHaveLength(4)
    expect(b.find(x => x.t === 'pills').pairs).toHaveLength(4)
    expect(lessonOf({ lesson: { steps: [{ pills: [{ en: 'Hi' }] }] } }).steps[0].pairs).toEqual([]) // нет пар — всё как раньше
  })
  it('у разных пар разные цвета, у пары ключевой фразы — лайм (4)', () => {
    const pairs = [['small', 'маленькую'], ["I'm trying to", 'я стараюсь'], ['large', 'большую'], ['both', 'обе']]
    expect([0, 1, 2, 3].map(i => pairColor(pairs, i, "I'm trying to"))).toEqual([0, 4, 1, 2])
  })
  it('слово и перевод красятся одним цветом: large — большую', () => {
    const pairs = [['small', 'маленькую'], ['large', 'большую']]
    const en = markText('Small or large for you?', { pairs, side: 0 }), ru = markText('Вам маленькую или большую?', { pairs, side: 1 })
    expect(en.filter(c => c.c >= 0).map(c => [c.text, c.c])).toEqual([['Small', 0], ['large', 1]])
    expect(ru.filter(c => c.c >= 0).map(c => [c.text, c.c])).toEqual([['маленькую', 0], ['большую', 1]])
    expect(en.map(c => c.text).join('')).toBe('Small or large for you?')
    expect(markText('нет, спасибо, я стараюсь', { pairs: [['No thanks', 'нет, спасибо']], side: 1 }).filter(c => c.c >= 0)[0].text).toBe('нет, спасибо') // знаки между словами не мешают
    expect(markText('largest', { pairs, side: 0 })).toEqual([{ text: 'largest', key: false, c: -1 }]) // слово целиком
  })
  it('слова фразы сверху: цвет на каждое слово пары', () => {
    expect(tokenPairs(['Small', 'or', 'large', 'for', 'you?'], [['small', 'маленькую'], ['large', 'большую']])).toEqual([0, -1, 1, -1, -1])
  })
  it('ключевая группа — один сплошной кусок со всеми пробелами внутри (единая линия), пара внутри ключа не рвёт его', () => {
    const parts = markText("No thanks, I'm trying to save money", { key: "I'm trying to", pairs: [["I'm trying to", 'я стараюсь'], ['save money', 'экономить']], side: 0 })
    expect(parts.filter(c => c.key)).toEqual([{ text: "I'm trying to", key: true, c: -1 }])
    expect(parts.find(c => c.c === 0)?.text).toBe('save money')
    expect(parts.map(c => c.text).join('')).toBe("No thanks, I'm trying to save money")
    const two = markText("I'm trying to, I'm trying to", { key: "I'm trying to" })
    expect(two.filter(c => c.key)).toHaveLength(2)
  })
  it('пары есть у шагов образца, а в каждой паре слова реально встречаются в данных шага', () => {
    for (const s of lessonOf({ lesson: MIKAFE_LESSON }).steps) {
      expect(s.pairs.length, s.id).toBeGreaterThan(0)
      const en = [s.ask?.text, ...s.pills.map(p => p.en)].join(' | '), ru = [s.ask?.ru, ...s.pills.map(p => p.ru)].join(' | ')
      const hit = s.pairs.some(([a, b]) => markText(en, { pairs: [[a, b]], side: 0 }).some(c => c.c >= 0) && markText(ru, { pairs: [[a, b]], side: 1 }).some(c => c.c >= 0))
      expect(hit, s.id).toBe(true)
    }
  })
  it('в одной фразе разные пары — разных цветов, и в фразе сверху, и в пилюлях (владелец 2026-12-20: «больше одного цвета на фразу»)', () => {
    const l = lessonOf({ lesson: MIKAFE_LESSON })
    let multi = 0
    for (const s of l.steps) {
      for (const [text, side] of [[s.ask?.text ?? '', 0], [s.ask?.ru ?? '', 1], ...s.pills.flatMap(p => [[p.en, 0], [p.ru, 1]])]) {
        const hits = markText(text, { key: l.key, pairs: s.pairs, side }).filter(c => c.c >= 0)
        const byPair = new Map()
        for (const h of hits) byPair.set(h.text.toLowerCase(), h.c)
        const colors = [...byPair.values()]
        expect(new Set(colors).size, `${s.id}: «${text}»`).toBe(colors.length) // разные слова — разные цвета
        if (colors.length >= 2) multi += 1
      }
    }
    expect(multi).toBeGreaterThanOrEqual(25)
    const size = l.steps.find(s => s.id === 'size')
    expect(new Set(markText(size.ask.text, { pairs: size.pairs }).filter(c => c.c >= 0).map(c => c.c)).size).toBe(3) // small, large, for you
    const order = l.steps.find(s => s.id === 'order')
    expect(new Set(markText('A pizza, please', { pairs: order.pairs }).filter(c => c.c >= 0).map(c => c.c)).size).toBe(2)
  })
})
