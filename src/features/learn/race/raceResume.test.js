import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readResume, saveResume, resumePlan, RESUME_KEY } from './raceResume.js'
import { buildGamePlan } from '../../pitrace/plan/racePlanGame.js'
import { buildRaceActs } from '../../pitrace/raceRecipe.js'
import { buildRaceStages } from '../../pitrace/raceStages.js'
import { sprintWords } from '../../pitrace/raceWords.js'
import { memoryOn } from '../../pitrace/raceMemory.js'
import { ruKey } from '../../pitrace/plan/racePlanReady.js'
import { CURRICULA, LESSONS, row } from '../../pitrace/plan/racePlanTestData.js'
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'

const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
const ALL = ['nice', 'meet', 'you', 'where', 'from', 'how', 'old', 'good', 'morning', 'thank', 'see', 'later']
const wordAudio = new Map(ALL.flatMap(w => [[w, { url: 'u' }], [ruKey(`пер-${w}`), { url: 'u' }]]))
const deps = { memory: ALL.map((w, i) => row(w, i % 3 === 0 ? 5 : 2, { due_on: i < 9 ? '2026-12-01' : '2026-12-20' })), curricula: CURRICULA, lessons: LESSONS, startedIds: ['m1', 'm2', 'm3'], phraseRows: [], audioMap: {}, ruMap: {}, sceneMap: {}, wordAudio, today: '2026-12-02', who: 'user', errors: [] }
const { plan } = buildGamePlan(deps, { run: 1 })
const conveyor = sprintWords(plan).map(w => wordKey(w.text))
const sentOf = keys => Object.fromEntries(keys.map(k => [k, 'good']))
const ids = p => buildRaceActs(p, false, true).acts.map(a => a.id)
const point = (stage, sent, over = {}) => ({ who: 'u1', day: '2026-12-02', stage, share: 0.5, sent, plan, ...over })

describe('точка «Продолжить игру»: хранение', () => {
  it('живёт до конца дня и только у своего пользователя', () => {
    const store = mem()
    saveResume(point('words', {}), store)
    expect(readResume('u1', '2026-12-02', store)).toMatchObject({ stage: 'words' })
    expect(readResume('u2', '2026-12-02', store)).toBe(null) // чужая — не показываем, но и не стираем
    expect(store.getItem(RESUME_KEY)).not.toBe(null)
    expect(readResume('u1', '2026-12-03', store)).toBe(null) // назавтра — только новая игра
    expect(store.getItem(RESUME_KEY)).toBe(null)
  })
  it('битая запись — нет точки', () => {
    const store = mem(); store.setItem(RESUME_KEY, '{')
    expect(readResume('u1', '2026-12-02', store)).toBe(null)
  })
})

describe('план продолжения', () => {
  it('исходный прод-план: конвейер, «Скажи», экзамен', () => {
    expect(ids(plan)).toEqual(['sprint', 'catch', 'phrases', 'boss', 'summary'])
    expect(conveyor.length).toBeGreaterThanOrEqual(6)
  })
  it('бросили в конвейере, все его слова сыграны — со «Скажи»; записанные слова едут в resume.sent, память пишется', () => {
    const p = resumePlan(point('words', sentOf(conveyor)))
    expect(p.startAt).toBe('phrases-ann')
    expect(ids(p)).toEqual(['phrases', 'boss', 'summary'])
    expect(p.resume.sent).toEqual(sentOf(conveyor))
    expect(memoryOn(p)).toBe(true)
    expect(buildRaceStages({ plan: p, tap: false, ru: true }).stages[0].act).toBe('phrases')
  })
  it('бросили в конвейере, несыгранных слов хватает на круг — игра с начала только с ними', () => {
    const played = conveyor.slice(0, conveyor.length - 3)
    const p = resumePlan(point('words', sentOf(played)))
    expect(p.startAt).toBeUndefined()
    const left = sprintWords(p).map(w => wordKey(w.text))
    expect(left).toHaveLength(3)
    expect(left.some(w => played.includes(w))).toBe(false)
    expect(ids(p).slice(0, 2)).toEqual(['sprint', 'catch'])
    expect(buildRaceStages({ plan: p, tap: false, ru: true }).stages.find(s => s.sid === 'sprint').words).toHaveLength(3)
  })
  it('осталось одно-два слова — конвейер не собираем, идём к «Скажи»', () => {
    const p = resumePlan(point('words', sentOf(conveyor.slice(0, conveyor.length - 2))))
    expect(p.startAt).toBe('phrases-ann')
  })
  it('бросили в «Скажи» — с начала «Скажи»', () => {
    const p = resumePlan(point('phrases', sentOf(conveyor)))
    expect(p.startAt).toBe('phrases-ann')
    expect(ids(p)[0]).toBe('phrases')
  })
  it('бросили на экзамене: отвеченные слова не возвращаются; осталось меньше трёх — продолжать нечего', () => {
    const exam = plan.exam.map(w => wordKey(w.text))
    expect(exam.length).toBeGreaterThanOrEqual(3)
    expect(resumePlan(point('boss', sentOf([...conveyor, exam[0]])))).toBe(null)
    const p = resumePlan(point('boss', sentOf(conveyor)))
    expect(p.startAt).toBe('boss-intro-ann')
    expect(ids(p)).toEqual(['boss', 'summary'])
  })
  it('короткая игра (без «Скажи» и экзамена), конвейер сыгран — продолжать нечего', () => {
    const short = { ...plan, phrases: [], exam: [] }
    expect(ids(short)).not.toContain('boss')
    const p = resumePlan(point('words', sentOf(conveyor), { plan: short }))
    expect(p === null || ids(p).includes('phrases')).toBe(true) // без фраз плана и экзамена — null (дежурные фразы стартового набора, если есть, — «Скажи»)
  })
  it('нет плана — null', () => {
    expect(resumePlan(null)).toBe(null)
    expect(resumePlan({ stage: 'words', sent: {}, plan: { game: 'x' } })).toBe(null)
  })
})

describe('проводка (сторож по исходникам)', () => {
  it('кнопка «Продолжить игру» — вместо строки игры; точка снимается на старте продолжения и по «начать заново»', () => {
    const launch = read('./RaceLaunch.jsx')
    expect(launch).toContain('data-testid="race-resume"')
    expect(launch.indexOf('if (resume.plan)')).toBeLessThan(launch.indexOf("if (st.kind === 'none')"))
    expect(launch).toContain('const anew = () => { clearResume(); setOpen(\'new\') }')
    expect(read('./RaceOverlay.jsx')).toContain('if (resume) clearResume()')
  })
  it('без сети этапы досылаются при входе во вкладку; сбой загрузки памяти — не «память пуста»', () => {
    const tab = read('../LearnTab.jsx')
    expect(tab).toContain('if (visible) { flushGameStageQueue(); reload() }')
    expect(tab).toContain('data-testid="learn-load-error"')
    expect(read('../useLearnData.js')).toContain('listWordMemoryStrict()')
  })
})
