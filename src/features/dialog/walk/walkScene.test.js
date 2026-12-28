// Обход ВСЕХ путей сцены финала (образцы, оба визита, пробный «Завтрак»): нет тупиков, итог согласован с пройденным, тексты после сцены целы при любом итоге.
import { describe, it, expect, vi } from 'vitest'
vi.mock('../engine/dialogJudge.js', async load => (await import('./walkMemo.js')).memoJudge(await load()))
import { walk, deadEnds, label } from './walkDirector.js'
import { collector, edgeChecks } from './walkInvariants.js'
import { checkOutcomes } from './walkOutcomes.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { SAMPLES } from './walk.samples.js'

describe('обход сцены: все пути', () => {
  it.each(SAMPLES)('%s', (name, dialog, base) => {
    const bad = collector()
    const run = walk(dialog, { onEdge: edgeChecks(dialog, base, bad) })
    expect(run.cut, 'обход не поместился в лимит состояний').toBe(false)
    const stuck = deadEnds(run.nodes).slice(0, 3).map(n => run.path(n).map(label).join(' | '))
    expect(stuck, 'тупики: из этих состояний сцену не закончить').toEqual([])
    const finals = run.nodes.filter(n => n.state.done)
    expect(finals.length).toBeGreaterThan(0)
    const steps = dialog.scene?.brief?.steps ?? []
    steps.forEach((step, i) => {
      if (step.take) return // «забрать заказ» закрывает экран после сцены (pizzaTake.js)
      const done = finals.filter(n => briefSteps(dialog, n.state.got ?? [], n.state.turnId, true)[i].done)
      expect(done.length, `шаг просьбы «${step.ru}» не закрывается ни на одном пути`).toBeGreaterThan(0)
    })
    checkOutcomes(dialog, run, bad)
    expect(bad.list()).toEqual([])
    console.log(`[обход] ${name}: состояний ${run.nodes.length}, переходов ${run.edges}, концов ${finals.length}`)
  }, 240000) // «выбрала Мия» — третий исход шага рядом с галочкой и крестиком: у режима частей состояний ~100 тысяч
})
