import { describe, it, expect } from 'vitest'
import { takeStage, LEAVE_MS, TAKE_AT, FINISH_AT } from './pizzaTake.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { BRIEF_STEPS } from '../engine/mikafeBrief.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'

describe('«Забери пиццу»', () => {
  it('порядок: пицца поехала → пункт отмечен, пока она в пути → итог наружу после паузы 3–4,5 с (список дел успевают прочитать)', () => {
    expect(takeStage(null)).toBe('idle')
    expect(takeStage(0)).toBe('leaving')
    expect(takeStage(TAKE_AT)).toBe('taken')
    expect(takeStage(FINISH_AT - 1)).toBe('taken')
    expect(takeStage(FINISH_AT)).toBe('fin')
    expect(TAKE_AT).toBeLessThan(LEAVE_MS)
    expect(FINISH_AT).toBeGreaterThanOrEqual(LEAVE_MS + 500)
    expect(FINISH_AT).toBeGreaterThanOrEqual(3000); expect(FINISH_AT).toBeLessThanOrEqual(4500)
  })
  it('последний пункт списка Пита — «Забери пиццу»: закрывается только когда пицца забрана', () => {
    expect(BRIEF_STEPS.at(-1).ru).toBe('Забрать заказ')
    const all = ['hi', 'pizza', 'large', 'half-yes']
    expect(briefSteps(MIKAFE_PARTS, all, 'end', true).map(x => x.done)).toEqual([true, true, true, false])
    expect(briefSteps(MIKAFE_PARTS, all, 'end', true, true).map(x => x.done)).toEqual([true, true, true, true])
  })
  it('сохранённая копия «Микафе» со старым списком получает шаги из кода', () => {
    const old = { ...MIKAFE_PARTS, texts: undefined, scene: { ...MIKAFE_PARTS.scene, brief: { ...MIKAFE_PARTS.scene.brief, steps: [{ ru: 'старый', got: ['pizza'] }] } } }
    expect(briefSteps(old, [], 'hello').map(x => x.ru)).toEqual(BRIEF_STEPS.map(s => s.ru))
  })
})
