import { describe, it, expect } from 'vitest'
import { briefSteps } from './dialogBrief.js'
import { MIKAFE_PARTS } from './mikafeParts.js'

describe('briefSteps — просьба Пита по шагам', () => {
  it('нет шагов — null', () => { expect(briefSteps({ scene: { brief: { ru: 'x' } } }, [], 'a')).toBe(null) })
  it('шаги «Микафе»: три задачи и «Забери пиццу», в начале ни одной галочки', () => {
    const s = briefSteps(MIKAFE_PARTS, null, 'hello')
    expect(s.map(x => x.ru)).toEqual(['Закажи мне пиццу', 'Я хочу большую пиццу', 'Пицца с двумя начинками', 'Забери пиццу'])
    expect(s.every(x => !x.done)).toBe(true)
  })
  it('галочки по принятым ответам; не тот ответ шаг не закрывает', () => {
    expect(briefSteps(MIKAFE_PARTS, ['hi', 'pizza', 'small', 'cheese'], 'dessert').map(x => x.done)).toEqual([true, false, false, false])
    expect(briefSteps(MIKAFE_PARTS, ['hi', 'pizza', 'large', 'half-yes'], 'dessert').map(x => x.done)).toEqual([true, true, true, false])
  })
  it('шаг по ходу (turn) и по достижению хода (reach)', () => {
    const d = { scene: { brief: { ru: 'x', steps: [{ ru: 'a', turn: 'cake' }, { ru: 'b', turn: 'tea', reach: 'bye' }] } } }
    expect(briefSteps(d, ['cake-sugar'], 'tea').map(x => x.done)).toEqual([true, false])
    expect(briefSteps(d, ['cake-sugar'], 'bye').map(x => x.done)).toEqual([true, true])
    expect(briefSteps(d, [], 'end', true).map(x => x.done)).toEqual([false, true])
  })
  it('провал шага (владелец 2026-12-21): «маленькая» вместо большой, «только одну» вместо обеих; успешный путь без провалов', () => {
    const f = ids => briefSteps(MIKAFE_PARTS, ids, 'dessert').map(x => (x.done ? 'done' : x.failed ? 'failed' : 'open'))
    expect(f(['hi', 'pizza', 'small'])).toEqual(['done', 'failed', 'open', 'open'])
    expect(f(['hi', 'pizza', 'large', 'cheese'])).toEqual(['done', 'done', 'open', 'open']) // один вкус — ещё не провал: на «половинках» можно сказать «обе»
    expect(f(['hi', 'pizza', 'large', 'cheese', 'half-no'])).toEqual(['done', 'done', 'failed', 'open'])
    expect(f(['hi', 'pizza', 'large', 'both'])).toEqual(['done', 'done', 'done', 'open'])
    expect(f(['hi', 'pizza', 'large', 'half-yes']).includes('failed')).toBe(false)
  })
})
