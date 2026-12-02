import { describe, it, expect } from 'vitest'
import { dueVisit, dueVisits, visitDialog, hasRevisit, targetHelp, addDays, dayOf } from './dialogRevisit.js'
import { MIKAFE } from '../engine/mikafeSample.js'
import { validateDialog } from '../engine/dialogModel.js'
import { beginDialog, hear, summarize } from '../engine/dialogDirector.js'
import { collectVoiceLines } from '../dialogVoice.js'
import { findRevisit } from '../../learn/revisit/useRevisit.js'

const at = day => `${day}T10:00:00`
const v = (visit, day, help = 0, module_id = 'm1') => ({ module_id, visit, help, done_at: at(day) })

describe('когда предлагать визит', () => {
  it('без финала визитов нет; первые два дня тоже', () => {
    expect(dueVisit([], '2026-12-10')).toBeNull()
    expect(dueVisit([v(1, '2026-12-01')], '2026-12-02')).toBeNull()
  })
  it('второй — через два дня и до недели; третий — через неделю', () => {
    const rows = [v(1, '2026-12-01')]
    expect(dueVisit(rows, '2026-12-03')).toMatchObject({ visit: 2, from: '2026-12-03' })
    expect(dueVisit(rows, '2026-12-07').visit).toBe(2)
    expect(dueVisit(rows, '2026-12-08').visit).toBe(3) // второй пропущен — третий всё равно приходит
    expect(dueVisit(rows, '2026-12-13').visit).toBe(3)
    expect(dueVisit(rows, '2026-12-14')).toBeNull() // окно закрылось: визит необязательный
  })
  it('второй пройден: до недели тихо, потом третий; пройдены все — ничего', () => {
    const rows = [v(1, '2026-12-01'), v(2, '2026-12-03', 0)]
    expect(dueVisit(rows, '2026-12-05')).toBeNull()
    expect(dueVisit(rows, '2026-12-08').visit).toBe(3)
    expect(dueVisit([...rows, v(3, '2026-12-08')], '2026-12-09')).toBeNull()
  })
  it('во втором визите понадобилась глубокая помощь — третий приходит раньше', () => {
    const rows = [v(1, '2026-12-01'), v(2, '2026-12-03', 2)]
    expect(dueVisit(rows, '2026-12-05')).toMatchObject({ visit: 3, from: '2026-12-05' })
    expect(dueVisit([v(1, '2026-12-01'), v(2, '2026-12-03', 1)], '2026-12-05')).toBeNull() // лёгкая подсказка сроки не двигает
  })
  it('несколько модулей: раньше открывшийся первым', () => {
    const due = dueVisits([v(1, '2026-12-01', 0, 'a'), v(1, '2026-11-25', 0, 'b'), v(1, '2026-12-09', 0, 'c')], '2026-12-03')
    expect(due.map(d => [d.moduleId, d.visit])).toEqual([['b', 3], ['a', 2]])
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02'); expect(dayOf(at('2026-12-01'))).toBe('2026-12-01')
  })
})

describe('диалог визита', () => {
  it('второй визит — второе содержание той же сцены: тот же id и цель, другие ходы и брифинг', () => {
    const d = visitDialog(MIKAFE, 2)
    expect(hasRevisit(MIKAFE)).toBe(true)
    expect(d).toMatchObject({ id: MIKAFE.id, visit: 2, start: 'drinks', target: MIKAFE.target })
    expect(d.turns.map(t => t.id)).toEqual(['drinks', 'both2', 'bigcake', 'whycake', 'bye'])
    expect(d.scene.brief.ru).toMatch(/родител/)
    expect(d.revisit).toBeUndefined()
    expect(validateDialog({ ...d, target: { ...d.target, words: [] } })).toEqual([])
  })
  it('второй визит проходится до конца: цель и перенос сказаны самостоятельно', () => {
    const d = visitDialog(MIKAFE, 2)
    let r = beginDialog(d)
    for (const a of ['both', "I'm trying to please both", "no thanks I'm trying to eat healthy", 'thank you']) r = hear(r.state, d, a)
    expect(r.done).toBe(true)
    expect(summarize(r.state).targetHits.map(h => [h.role, h.help])).toEqual([['target', 0], ['transfer', 0]])
    expect(targetHelp(summarize(r.state))).toBe(0)
  })
  it('третий визит — первый сценарий; у диалога без второго содержания второго визита нет', () => {
    const d = visitDialog(MIKAFE, 3)
    expect(d.turns).toBe(MIKAFE.turns); expect(d.visit).toBe(3); expect(d.revisit).toBeUndefined()
    const { revisit: _r, ...plain } = MIKAFE
    expect(visitDialog(plain, 2)).toBeNull()
    expect(visitDialog(null, 2)).toBeNull()
  })
  it('реплики второго визита попадают в озвучку диалога; ошибка во втором содержании видна линтеру', () => {
    expect(collectVoiceLines(MIKAFE).map(l => l.text)).toContain('Two different drinks? Why not just tea?')
    const bad = JSON.parse(JSON.stringify(MIKAFE))
    bad.revisit.turns[1].intents[0].target = false
    expect(validateDialog(bad).some(p => p.path.startsWith('revisit.') && /второй визит/.test(p.text))).toBe(true)
  })
})

describe('поиск визита для «Моей памяти»', () => {
  const curricula = async () => [{ id: 'm1', lesson_ids: ['s', 'w', 'fin'] }]
  const script = async id => (id === 'fin' ? { script: { pitDialog: MIKAFE } } : null)
  it('открыт второй визит — отдаёт диалог со вторым содержанием', async () => {
    const r = await findRevisit({ visits: async () => [v(1, '2026-12-01')], curricula, script, today: '2026-12-03' })
    expect(r).toMatchObject({ moduleId: 'm1', visit: 2 }); expect(r.dialog.start).toBe('drinks')
  })
  it('нет визитов, нет диалога в уроке или у диалога нет второго содержания — null', async () => {
    expect(await findRevisit({ visits: async () => [], curricula, script, today: '2026-12-03' })).toBeNull()
    expect(await findRevisit({ visits: async () => [v(1, '2026-12-01')], curricula, script: async () => ({ script: {} }), today: '2026-12-03' })).toBeNull()
    const { revisit: _r, ...plain } = MIKAFE
    expect(await findRevisit({ visits: async () => [v(1, '2026-12-01')], curricula, script: async () => ({ script: { pitDialog: plain } }), today: '2026-12-03' })).toBeNull()
  })
})
