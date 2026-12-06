import { describe, it, expect } from 'vitest'
import { normalizePlan } from './rehearsalPlan.js'
import { buildRehearsalStages, labelsForRehearsal } from './rehearsalStages.js'
import { neededTexts, hasIntroLine, firstLines } from './rehearsalPrepare.js'
import { drillOutcome, normalizeDrill } from './drillStages.js'
import { createJournal, record, nextRunnable } from './rehearsalJournal.js'

const plan = normalizePlan({ phrase: 'Репетиция | заказа', translation: 'готово', source: 'sim', drill: [
  { en: 'large', ru: 'большая' },
  { en: 'Large, | please', ru: 'большую, пожалуйста' },
  { en: "I'm trying to | save money", ru: 'я стараюсь экономить', blind: true },
] })

describe('«Репетиция заказа»: план-список → стадии конвейера', () => {
  it('план хранит пункты; озвучка нужна каждому куску; вступления Пита нет', () => {
    expect(plan.drill).toHaveLength(3)
    expect(neededTexts(plan)).toEqual(['large', 'please', "I'm trying to", 'save money'])
    expect(hasIntroLine(plan)).toBe(false)
    expect(firstLines(plan)).toEqual([])
    expect(normalizeDrill([{ en: ' | ' }, null])).toEqual([])
  })
  it('пункт: плашка с переводом → диктор → твоя очередь → ученик; повтор — только после промаха', () => {
    const { stages } = buildRehearsalStages({ plan })
    expect(stages.slice(0, 4).map(s => s.type)).toEqual(['announce', 'dictor', 'turn', 'student'])
    expect(stages[0].round.title).toBe('большая')
    expect(stages[1].plan.pills.map(p => [p.lane, p.text])).toEqual([[1, 'large']]) // одно слово — по центру
    const j = createJournal()
    record(j, stages[3], 'win')
    expect(stages[nextRunnable(stages, 4, j)].sid).toBe('drill-1-ann') // без промаха повтор пропущен
    const two = stages.find(s => s.sid === 'drill-1-d')
    expect(two.plan.pills.map(p => [p.lane, p.text])).toEqual([[0, 'Large,'], [1, 'please']])
    expect(labelsForRehearsal(two, plan.chunks).map(l => l.text)).toEqual(['Large,', 'please', ''])
  })
  it('пункт вслепую: без диктора и без подписей; после «не успел» подпись — текст пункта', () => {
    const { stages } = buildRehearsalStages({ plan })
    const blind = stages.filter(s => s.drill === 2 && !s.cond)
    expect(blind.map(s => s.type)).toEqual(['announce', 'turn', 'student'])
    expect(labelsForRehearsal(blind[2], plan.chunks).every(l => !l.text)).toBe(true)
    expect(labelsForRehearsal(blind[2], plan.chunks, [0])[0].text).toBe("I'm trying to")
  })
  it('итог: сам / с повтором / не дался', () => {
    const { stages } = buildRehearsalStages({ plan })
    const j = createJournal(), at = sid => stages.find(s => s.sid === sid)
    record(j, at('drill-0'), 'win')
    record(j, at('drill-1'), 'fail'); record(j, at('drill-1r'), 'win')
    expect(drillOutcome(plan, j).map(x => [x.key, x.result])).toEqual([['large', 'self'], ['large please', 'helped'], ['i am trying to save money', 'none']])
  })
})
