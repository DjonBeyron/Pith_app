import { describe, it, expect, vi, afterEach } from 'vitest'
import { drillOf, drillPlan, readDrill, saveDrill, knownInDrill } from './dialogDrill.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { buildRehearsalStages } from '../../rehearsal/rehearsalStages.js'
import { nudgeOptions } from '../engine/dialogNudge.js'

afterEach(() => vi.unstubAllGlobals())
const store = () => { const mem = {}; vi.stubGlobal('localStorage', { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) } }) }

describe('«Репетиция заказа» финала', () => {
  it('у диалога без drill репетиции нет', () => { expect(drillOf({ id: 'x' })).toBe(null); expect(drillPlan({ id: 'x' })).toBe(null) })
  it('«Микафе»: слова → готовые ответы → фразы, последний пункт — по переводу; из плана собираются стадии игры', () => {
    const plan = normalizePlan(drillPlan(MIKAFE_PARTS))
    expect(plan.drill.map(d => d.chunks.length)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2])
    expect(plan.drill.at(-1).blind).toBe(true)
    expect(plan.drill.every(d => d.ru)).toBe(true)
    const { stages } = buildRehearsalStages({ plan })
    expect(stages.filter(s => s.type === 'student' && !s.cond)).toHaveLength(11)
  })
  it('каждый готовый ответ репетиции есть среди подсказок кафе (иначе связь с подсказками не сработает)', () => {
    const shown = new Set(MIKAFE_PARTS.turns.flatMap(t => nudgeOptions(t, true)?.items ?? []).map(o => o.text))
    for (const en of ['Large, please', 'Both, please', 'No, thanks']) expect(shown.has(en), en).toBe(true)
  })
  it('пройдена — запоминается; сказанное само в сцене узнаётся по тексту подсказки', () => {
    store()
    expect(readDrill('mikafe-pizza').done).toBe(false)
    saveDrill('mikafe-pizza', [{ key: 'large please', result: 'self' }, { key: 'both please', result: 'helped' }])
    const st = readDrill('mikafe-pizza')
    expect(st.done).toBe(true)
    expect(knownInDrill(st, 'Large, please')).toBe(true)
    expect(knownInDrill(st, 'Both, please')).toBe(false)
    expect(knownInDrill(st, 'Hi')).toBe(false)
  })
})
