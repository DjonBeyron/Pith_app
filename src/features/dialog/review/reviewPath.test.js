import { describe, it, expect } from 'vitest'
import { buildPath, pickChoice, optionsOf, SILENCE_KEY } from './reviewPath.js'

const line = t => [{ text: t }]
const dialog = {
  start: 'size',
  target: { phrase: "I'm trying to", parts: ["I'm trying to"] },
  turns: [
    { id: 'size', ask: line('Which size?'), pickIntent: 'big', next: 'cake',
      intents: [{ id: 'big', say: 'large', ideal: 'Large', also: ['A large one'], react: line('Good.') }, { id: 'small', say: 'small', ideal: 'Small', react: line('Okay.') }] },
    { id: 'cake', must: true, ask: line('Cake?'), reprompt: line('Sorry, cake?'), rephrase: line('Would you like cake?'), next: 'bye',
      intents: [{ id: 'no', say: 'no thanks', ideal: 'No, thanks', retry: true, react: line('Why not?') }, { id: 'why', say: "i'm trying to save money", ideal: "I'm trying to save money", target: true, react: line('I see.') }] },
    { id: 'bye', ask: line('Bye!'), next: 'end', intents: [{ id: 'bye', say: 'bye', ideal: 'Bye', react: line('See you!') }] },
  ],
}

describe('buildPath', () => {
  it('путь по умолчанию доходит до конца', () => {
    const p = buildPath(dialog)
    expect(p.end).toBe('done')
    expect(p.steps.map(s => s.turnId)).toEqual(['size', 'cake', 'bye'])
    expect(p.steps[1].chosen).toBe('why')
    expect(p.tail[0].text).toBe('See you!')
  })
  it('варианты: образец, also и служебные', () => {
    expect(optionsOf(dialog.turns[0]).map(o => o.key)).toEqual(['big', 'big#1', 'small', SILENCE_KEY, 'blah'])
    expect(optionsOf(dialog.turns[0])[0].heard).toBe('large')
  })
  it('ответ-возврат оставляет тот же ход и добавляет шаг', () => {
    const p = buildPath(dialog, { 1: 'no' })
    expect(p.steps.map(s => s.turnId)).toEqual(['size', 'cake', 'cake', 'bye'])
    expect(p.steps[2].mia[0].text).toBe('Why not?')
  })
  it('выбор на шаге сбрасывает последующие', () => {
    const c = pickChoice({ 0: 'big', 1: 'no', 2: 'why' }, 1, 'why')
    expect(c).toEqual({ 0: 'big', 1: 'why' })
    expect(buildPath(dialog, pickChoice({ 1: 'no', 2: 'x' }, 0, 'small')).steps).toHaveLength(3)
  })
  it('молчание на must не проводит дальше', () => {
    const p = buildPath(dialog, { 1: SILENCE_KEY, 2: SILENCE_KEY, 3: SILENCE_KEY, 4: SILENCE_KEY, 5: SILENCE_KEY }, { max: 6 })
    expect(p.steps.filter(s => s.turnId === 'cake').length).toBeGreaterThan(2)
    expect(p.steps.some(s => s.turnId === 'bye')).toBe(false)
    expect(p.end).toBe('max')
  })
  it('max ограничивает число шагов', () => {
    expect(buildPath(dialog, { 1: 'no', 2: 'no', 3: 'no', 4: 'no' }, { max: 3 })).toMatchObject({ end: 'max', steps: { length: 3 } })
  })
})
