import { describe, it, expect } from 'vitest'
import { examWords, examCountdown, EXAM_MAX } from './examWords.js'
import { personalNorm, examZone, examOutcome, examEvents, EXAM_TUNE, EXAM_HELP } from './examNorm.js'
import { buildGamePlan } from '../plan/racePlanGame.js'
import { ruKey } from '../plan/racePlanReady.js'
import { sprintWords, extrasOf } from '../raceWords.js'
import { buildRaceActs } from '../raceRecipe.js'
import { raceTexts } from '../raceTexts.js'
import { buildRaceStages } from '../raceStages.js'
import { bossFill } from './bossWords.js'
import { row, deps } from '../plan/racePlanTestData.js'

const ALL = ['nice', 'meet', 'where', 'from', 'how', 'old', 'good', 'morning', 'thank', 'see', 'later']
const lib = new Map(ALL.flatMap(w => [[w, { url: 'u' }], [ruKey(`пер-${w}`), { url: 'u' }]]))
const D = memory => deps({ memory, wordAudio: lib, today: '2026-12-02', errors: [] })
const due = (w, step, at = '2026-11-01T00:00:00Z') => row(w, step, { due_on: '2026-12-01', last_reviewed_at: at })
const later = (w, step) => row(w, step, { due_on: '2026-12-30' })

describe('слова экзамена: усвоенные, которым пора', () => {
  it('меньше трёх — экзамена нет; счётчик говорит, сколько не хватает', () => {
    const d = D([due('nice', 5), due('meet', 5), later('where', 5), due('from', 2)])
    expect(examWords(d)).toEqual([])
    expect(examCountdown(d)).toEqual({ learned: 3, ready: 2, min: 3, need: 1 })
  })
  it('только шаг 5, не постоянная память, пора; давно не повторявшиеся первыми; не больше шести', () => {
    const mem = [due('nice', 5, '2026-11-10T00:00:00Z'), due('meet', 5, '2026-10-01T00:00:00Z'), due('where', 5, '2026-11-05T00:00:00Z'),
      due('from', 4), later('how', 5), row('old', 5, { due_on: '2026-12-01', settled_on: '2026-11-01' })]
    expect(examWords(D(mem)).map(w => w.text)).toEqual(['meet', 'where', 'nice'])
    expect(examWords(D(ALL.map(w => due(w, 5))))).toHaveLength(EXAM_MAX)
  })
  it('прод-план откладывает слова экзамена: до финала они не летят', () => {
    const mem = [due('nice', 5), due('meet', 5), due('where', 5), ...['from', 'how', 'old', 'good', 'morning', 'thank'].map(w => due(w, 2))]
    const { ok, plan } = buildGamePlan(D(mem))
    expect(ok).toBe(true)
    expect(plan.exam.map(w => w.text).sort()).toEqual(['meet', 'nice', 'where'])
    const flying = [...sprintWords(plan), ...extrasOf(plan)].map(w => w.text)
    for (const w of ['nice', 'meet', 'where']) expect(flying).not.toContain(w)
    expect(buildRaceActs(plan, false, false).acts.find(x => x.id === 'boss').words.map(w => w.text).sort()).toEqual(['meet', 'nice', 'where']) // финал — экзамен по этим словам
    expect(raceTexts(plan)).toEqual(expect.arrayContaining(['nice', 'meet', 'where'])) // их озвучка греется к старту
    expect(plan.examLeft).toBe(0)
    const { stages } = buildRaceStages({ plan, rate: 1, tap: false, ru: false })
    expect(bossFill(stages, { sprint: { words: [], results: {} }, catch: { words: [], results: {} } }, plan.seed)).toBeGreaterThanOrEqual(0)
    const round = stages.find(x => x.sid === 'boss')
    expect(round.empty).toBe(false)
    expect(round.words.map(w => w.text).sort()).toEqual(['meet', 'nice', 'where']) // круг экзамена едет на этих словах
  })
  it('экзамена нет — усвоенные слова летят как обычные, plan.exam пуст', () => {
    const { plan } = buildGamePlan(D([due('nice', 5), ...['meet', 'where', 'from', 'how', 'old'].map(w => due(w, 2))]))
    expect(plan.exam).toEqual([])
    expect(plan.examLeft).toBe(2)
    expect(buildRaceActs(plan, false, false).acts.some(x => x.id === 'boss')).toBe(false) // нет слов экзамена — финала нет
    expect(sprintWords(plan).map(w => w.text)).toContain('nice')
  })
})

describe('шкала реакции: личная норма', () => {
  it('норма — медиана верных ответов; мало данных — по умолчанию; в пределах', () => {
    expect(personalNorm([1000, 3000, 1500])).toBe(1500)
    expect(personalNorm([1000, 2000, 1400, 1600])).toBe(1500)
    expect(personalNorm([1000, 1200])).toBe(EXAM_TUNE.defaultMs)
    expect(personalNorm([300, 300, 300])).toBe(EXAM_TUNE.floorMs)
    expect(personalNorm([9000, 9000, 9000])).toBe(EXAM_TUNE.ceilMs)
    expect(personalNorm([NaN, -5, null])).toBe(EXAM_TUNE.defaultMs)
  })
  it('зона — относительно нормы, а не секунд', () => {
    expect([examZone(1900, 1500), examZone(2000, 1500), examZone(3750, 1500), examZone(3800, 1500)]).toEqual(['fast', 'mid', 'mid', 'slow'])
    expect(examZone(3800, 3000)).toBe('fast') // медленному игроку — своя зелёная зона
    expect(examZone(NaN, 1500)).toBe('slow')
  })
  it('в память: быстро и верно — good, верно — hard, не назвал — again; сырое время в журнал', () => {
    expect([examOutcome({ ok: true, zone: 'fast' }), examOutcome({ ok: true, zone: 'mid' }), examOutcome({ ok: true, zone: 'slow' }), examOutcome({ ok: false, zone: 'fast' })]).toEqual(['good', 'hard', 'hard', 'again'])
    expect(examEvents({ ms: 1234.6, norm: 1500, zone: 'fast' })).toEqual({ exam: true, ms: 1235, norm: 1500, zone: 'fast' })
  })
  it('справка админа называет действующие числа', () => {
    expect(EXAM_HELP.join(' ')).toContain(String(EXAM_TUNE.fast))
    expect(EXAM_HELP.join(' ')).toContain('EXAM_TUNE')
  })
})
