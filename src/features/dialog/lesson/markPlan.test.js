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
  it('выделение только от трёх слов: фразы из двух слов — без выделения ни в английском, ни в переводе (и в пилюлях, и сверху)', () => {
    for (const t of ['Small, please', 'Large, please', 'Both, please', 'Cheese, please', 'Yes, please', 'No, thanks', 'Again, please', 'Thank you', 'Good choice!', 'Hello']) expect(pick(t), t).toBeUndefined()
    expect(pick('A pizza, please')).toBeTruthy() // три слова
    expect(pick("I'm trying to…")).toBeTruthy()
  })
  it('приоритет 1 — слова модуля: в «Hi! Welcome to Mikafe.» выделено to, в переводе — «в»', () => {
    expect(pick('Hi! Welcome to Mikafe.')).toEqual(['to', 'в'])
    expect(pick('A pizza, please')).toEqual(['please', 'пожалуйста'])
    expect(pick('No thanks, I\'m trying to save money')[0]).toBe("I'm trying to")
  })
  it('приоритет 3 — самое содержательное (длинное, не служебное); с русским словом в переводе', () => {
    expect(pick('Small or large for you?')).toEqual(['small', 'маленькую'])
    expect(pick('A salad then? Very healthy!')).toEqual(['healthy', 'полезно'])
    expect(pick('Only the pizza then! See you soon!')[0]).toBe('See you soon')
  })
  it('приоритет 2 — слабые слова из «Моей памяти» выше обычных, но ниже слов модуля', () => {
    const p = planMarks(lesson, { weak: ['large', 'cola'] })
    expect(p.get(markKey('Small or large for you?'))).toEqual(['large', 'большую'])
    expect(pick('A cola then? Only one dollar!')[0]).toBe('dollar') // без памяти
    expect(p.get(markKey('A cola then? Only one dollar!'))[0]).toBe('cola') // слабое слово обошло более длинное
    expect(p.get(markKey('A pizza, please'))[0]).toBe('please')
  })
  it('детерминированно; у каждого выделения русский эквивалент в переводе, а само слово есть во фразе', () => {
    expect([...planMarks(lesson)]).toEqual([...plan])
    for (const s of lesson.steps) {
      const units = [s.ask && !s.ask.hidden ? [s.ask.text, s.ask.ru] : null, ...s.pills.map(p => [p.en, p.ru]), s.reply ? [s.reply.text, s.reply.ru] : null].filter(Boolean)
      for (const [text, ru] of units) {
        const pair = pick(text)
        if (!pair) continue
        expect(markRange(text, pair[0]), text).toBeTruthy()
        if (ru) expect(markRange(ru, pair[1]), `${s.id}: «${ru}»`).toBeTruthy()
      }
    }
  })
  it('в одном наборе пилюль одно слово не выделяется дважды; повтор «please» в «A pizza, please» / «One pizza, please» невозможен', () => {
    for (const s of lesson.steps) {
      const marks = s.pills.map(p => pick(p.en)).filter(Boolean).map(x => markKey(x[0])).filter(x => !lesson.phrases.includes(x)) // фраза модуля зелёная в каждой пилюле
      expect(new Set(marks).size, s.id).toBe(marks.length)
    }
    expect(pick('A pizza, please')[0]).not.toBe(pick('One pizza, please')[0])
  })
  it('строго не повторять: выделенное раньше уступает ЛЮБОМУ другому кандидату (даже слабее уровнем), повтор — только если других нет', () => {
    const l = { moduleWords: ['red'], steps: [
      { pairs: [['red', 'красный'], ['blue', 'синий'], ['green', 'зелёный']], pills: [{ en: 'red and blue', ru: 'красный и синий' }, { en: 'blue and red car', ru: 'синий и красный' }] },
      { pairs: [['red', 'красный']], ask: { text: 'a red car', ru: 'красный' }, pills: [] },
    ] }
    const p = planMarks(l)
    expect(p.get(markKey('red and blue'))[0]).toBe('red')
    expect(p.get(markKey('blue and red car'))[0]).toBe('blue') // red уже было, blue — новый кандидат (уровнем ниже), он и выигрывает
    expect(p.get(markKey('a red car'))[0]).toBe('red') // других кандидатов нет — повтор допустим
  })
})
