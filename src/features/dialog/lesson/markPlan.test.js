import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf } from './lessonScript.js'
import { pairsOf, markKey, markRange, markText, tokenMark, planMarks } from './markPlan.js'

const lesson = lessonOf({ lesson: MIKAFE_LESSON })
const plan = planMarks(lesson)
const pick = t => plan.get(markKey(t))

describe('выделение слов: одно на фразу', () => {
  it('формат пар: [en, ru], кривые отбрасываются; moduleWords и три реплики hideTr в данных урока', () => {
    expect(pairsOf([['to', 'в'], ['x'], 'y', ['', 'z'], [' both ', ' обе ']])).toEqual([['to', 'в'], ['both', 'обе']])
    expect(lesson.moduleWords).toEqual(["I'm", 'trying', 'to', 'please', 'both'])
    expect(lesson.hideTr).toHaveLength(3)
  })
  it('markText: ровно одно (первое) вхождение целым словом, склейка без потерь; tokenMark — одна группа слов', () => {
    const parts = markText('Small or large, small', 'small')
    expect(parts.filter(c => c.mark).map(c => c.text)).toEqual(['Small'])
    expect(parts.map(c => c.text).join('')).toBe('Small or large, small')
    expect(markText('largest', 'large')).toEqual([{ text: 'largest', mark: false }])
    expect(markRange('нет, спасибо, я стараюсь', 'нет спасибо')).toEqual({ start: 0, end: 12 })
    expect(tokenMark(['No', 'thanks,', "I’m", 'trying', 'to', 'go'], "I'm trying to")).toEqual([false, false, true, true, true, false])
  })
  it('приоритет 1 — слова модуля: в «Hi! Welcome to Mikafe.» выделено to, в переводе — «в»', () => {
    expect(pick('Hi! Welcome to Mikafe.')).toEqual(['to', 'в'])
    expect(pick('A pizza, please')).toEqual(['please', 'пожалуйста'])
    expect(pick("No thanks, I'm trying to save money")).toEqual(["I'm trying to", 'я стараюсь'])
  })
  it('повтор слов модуля вращается: «Both, please» получает both, а не засевшее please', () => {
    expect(pick('Both, please')).toEqual(['both', 'обе'])
    expect(pick('Cheese, please')[0]).toBe('please')
  })
  it('приоритет 3 — самое содержательное (длинное, не служебное); с русским словом в переводе', () => {
    expect(pick('Small or large for you?')).toEqual(['small', 'маленькую'])
    expect(pick('A salad then? Very healthy!')).toEqual(['healthy', 'полезно'])
    expect(pick('Only the pizza then! See you soon!')[0]).toBe('See you soon')
    expect(pick('Hello')).toEqual(['Hello', 'здравствуйте'])
  })
  it('приоритет 2 — слабые слова из «Моей памяти» выше обычных, но ниже слов модуля', () => {
    const p = planMarks(lesson, { weak: ['large', 'pizza'] })
    expect(p.get(markKey('Small or large for you?'))).toEqual(['large', 'большую'])
    expect(p.get(markKey('Only the pizza then! See you soon!'))[0]).toBe('pizza')
    expect(p.get(markKey('A pizza, please'))[0]).toBe('please') // модуль всё равно выше
  })
  it('детерминированно; у каждой показываемой фразы и пилюли ровно одно выделение, у выбранного слова есть русский эквивалент в переводе', () => {
    expect([...planMarks(lesson)]).toEqual([...plan])
    for (const s of lesson.steps) {
      const units = [s.ask && !s.ask.hidden ? [s.ask.text, s.ask.ru] : null, ...s.pills.map(p => [p.en, p.ru]), s.reply ? [s.reply.text, s.reply.ru] : null].filter(Boolean)
      for (const [text, ru] of units) {
        const pair = pick(text)
        expect(pair, `${s.id}: «${text}»`).toBeTruthy()
        expect(markRange(text, pair[0]), text).toBeTruthy()
        if (ru) expect(markRange(ru, pair[1]), `${s.id}: «${ru}»`).toBeTruthy()
      }
    }
  })
  it('не повторять выделение за репетицию: одинаковый кандидат уступает другому того же уровня, пока есть из чего выбирать', () => {
    const l = { moduleWords: [], steps: [{ pairs: [['red', 'красный'], ['blue', 'синий']], pills: [{ en: 'red blue', ru: 'красный синий' }, { en: 'blue red', ru: 'синий красный' }, { en: 'red', ru: 'красный' }] }] }
    const p = planMarks(l)
    expect([...p.values()].map(x => x[0])).toEqual(['blue', 'red', 'red']) // blue/red длиннее: 'blue' (4) > 'red'; затем 'red' (ещё не было); кандидатов больше нет — повтор
  })
})
