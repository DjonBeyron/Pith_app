import { describe, it, expect } from 'vitest'
import { briefSteps } from './dialogBrief.js'
import { MIKAFE_PARTS } from './mikafeParts.js'

describe('briefSteps — просьба Пита по шагам', () => {
  it('нет шагов — null', () => { expect(briefSteps({ scene: { brief: { ru: 'x' } } }, [], 'a')).toBe(null) })
  it('шаги «Микафе»: в начале ни одной галочки', () => {
    const s = briefSteps(MIKAFE_PARTS, null, 'hello')
    expect(s.length).toBe(5)
    expect(s.every(x => x.ru && !x.done)).toBe(true)
  })
  it('галочки по принятым ответам; не тот ответ шаг не закрывает', () => {
    const s = briefSteps(MIKAFE_PARTS, ['hi', 'pizza', 'small', 'cheese', 'dessert-sugar'], 'salad')
    expect(s.map(x => x.done)).toEqual([false, false, true, false, false])
  })
  it('пропущенный ход закрывается, когда сцена дошла до прощания', () => {
    const s = briefSteps(MIKAFE_PARTS, ['hi', 'pizza', 'large', 'both', 'dessert-money', 'drink-soda', 'salad-less'], 'bye')
    expect(s.map(x => x.done)).toEqual([true, true, true, true, true])
    expect(briefSteps(MIKAFE_PARTS, [], 'end', true).at(-1).done).toBe(true)
  })
})
