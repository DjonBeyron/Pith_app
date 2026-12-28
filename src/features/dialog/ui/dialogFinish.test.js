import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  getProfile: vi.fn(), completeLesson: vi.fn(), bump: vi.fn(), award: vi.fn(), refresh: vi.fn(), firstDay: vi.fn(), session: vi.fn(), saveStars: vi.fn(), visit: vi.fn(), localStars: vi.fn(), localXp: vi.fn(),
}))
vi.mock('../../../shared/api/profileApi.js', () => ({ getProfile: m.getProfile, completeLesson: m.completeLesson }))
vi.mock('../../../shared/api/streakApi.js', () => ({ bumpStreakOnLesson: m.bump }))
vi.mock('../../../shared/api/ticketApi.js', () => ({ awardModuleTicket: m.award }))
vi.mock('../../../shared/api/profileCache.js', () => ({ refreshProfile: m.refresh }))
vi.mock('../../streak/firstDaySignal.js', () => ({ markFirstDay: m.firstDay }))
vi.mock('../../../shared/api/viewSession.js', () => ({ viewSession: m.session }))
vi.mock('../../../shared/api/starsApi.js', () => ({ saveLessonStars: m.saveStars }))
vi.mock('../../../shared/api/dialogVisitsApi.js', () => ({ markDialogVisit: m.visit }))
vi.mock('../../../shared/lib/lessonStars.js', () => ({ setLocalStars: m.localStars }))
vi.mock('../../../shared/lib/localProfile.js', () => ({ addLocalXp: m.localXp }))

import { finishDialog, finishInTime, mergeReward } from './dialogFinish.js'
import { ticketLine, noteLine, independenceLine } from './dialogResultText.js'

beforeEach(() => {
  Object.values(m).forEach(f => f.mockReset())
  m.session.mockResolvedValue({ user: { id: 'u' } })
  m.visit.mockResolvedValue({ ok: true })
  m.getProfile.mockResolvedValue({ xp: 10 })
  m.completeLesson.mockResolvedValue(12)
  m.bump.mockResolvedValue({ incremented: false })
  m.award.mockResolvedValue({ ok: true, clean: false })
})

describe('finishDialog', () => {
  it('залогиненный: сначала зачёт урока, потом билет с числом огоньков, XP из ответа сервера', async () => {
    const order = []
    m.completeLesson.mockImplementation(async () => { order.push('complete'); return 12 })
    m.award.mockImplementation(async () => { order.push('award'); return { ok: true } })
    const r = await finishDialog({ lessonId: 'L1', finalTicket: { moduleId: 'M1' }, hints: 2 })
    expect(order).toEqual(['complete', 'award'])
    expect(m.award).toHaveBeenCalledWith('M1', 2)
    expect(r).toEqual({ guest: false, awarded: 12, ticket: { ok: true } })
    expect(m.refresh).toHaveBeenCalled()
  })
  it('не финал модуля: билета нет, серия закрывается', async () => {
    const r = await finishDialog({ lessonId: 'L1', hints: 0 })
    expect(m.award).not.toHaveBeenCalled()
    expect(m.bump).toHaveBeenCalled()
    expect(r.ticket).toBeNull()
  })
  it('самый первый закрытый день — сигнал «Путь начался»', async () => {
    m.bump.mockResolvedValue({ incremented: true, streak: 1, longest: 1 })
    await finishDialog({ lessonId: 'L1' })
    expect(m.firstDay).toHaveBeenCalled()
  })
  it('гость (нет сессии): на сервер ничего не уходит, XP урока — локально', async () => {
    m.session.mockResolvedValue(null)
    const r = await finishDialog({ lessonId: 'L1', finalTicket: { moduleId: 'M1' }, stars: 2, lessonXp: 20 })
    expect(r).toEqual({ guest: true, awarded: 20, ticket: null })
    expect(m.completeLesson).not.toHaveBeenCalled()
    expect(m.award).not.toHaveBeenCalled()
    expect(m.localXp).toHaveBeenCalledWith(20)
    expect(m.localStars).toHaveBeenCalledWith('L1', 2)
  })
  it('звёзды — локально и на сервер после зачёта урока', async () => {
    const order = []
    m.completeLesson.mockImplementation(async () => { order.push('complete'); return 0 })
    m.saveStars.mockImplementation(async () => { order.push('stars'); return 3 })
    await finishDialog({ lessonId: 'L1', stars: 3 })
    expect(order).toEqual(['complete', 'stars'])
    expect(m.localStars).toHaveBeenCalledWith('L1', 3)
    expect(m.saveStars).toHaveBeenCalledWith('L1', 3)
  })
  it('без lessonId (предпросмотр) начислений нет', async () => {
    const r = await finishDialog({ finalTicket: null })
    expect(m.completeLesson).not.toHaveBeenCalled()
    expect(r.awarded).toBe(0)
  })
  // Настоящие API на сбое не бросают: getProfile и awardModuleTicket отдают null, completeLesson — 0 и зовёт onError
  it('сбой сети: залогиненный не становится гостем', async () => {
    m.getProfile.mockResolvedValue(null)
    expect(await finishDialog({ lessonId: 'L1' })).toEqual({ guest: false, awarded: 0, ticket: null, failed: true })
  })
  it('ошибка зачёта урока, билета или визита — итог помечен failed', async () => {
    m.completeLesson.mockImplementation(async (_id, { onError }) => { onError(); return 0 })
    expect(await finishDialog({ lessonId: 'L1' })).toMatchObject({ awarded: 0, failed: true })
    m.completeLesson.mockResolvedValue(12)
    m.award.mockResolvedValue(null)
    expect(await finishDialog({ lessonId: 'L1', finalTicket: { moduleId: 'M1' } })).toMatchObject({ awarded: 12, failed: true })
    m.visit.mockResolvedValue({ ok: false, reason: 'net' })
    expect(await finishDialog({ lessonId: 'L1', moduleId: 'M1' })).toMatchObject({ failed: true })
    expect(await finishDialog({ lessonId: 'L1', moduleId: 'M1', visit: 2 })).toMatchObject({ failed: true })
  })
  it('уже начисленный урок (0 XP без ошибки) — не сбой', async () => {
    m.completeLesson.mockResolvedValue(0)
    expect((await finishDialog({ lessonId: 'L1' })).failed).toBeUndefined()
  })
  it('сервер молчит — через потолок ожидания failed', async () => {
    expect(await finishInTime({}, { ms: 5, finish: () => new Promise(() => {}) })).toMatchObject({ failed: true })
  })
  it('повтор не теряет уже полученные билет и XP', () => {
    const r = mergeReward({ awarded: 12, ticket: { ok: true }, failed: true }, { awarded: 0, ticket: { ok: false, reason: 'already' } })
    expect(r).toEqual({ awarded: 12, ticket: { ok: true } })
  })
})

describe('тексты итога', () => {
  const fin = { moduleId: 'M1' }
  it('билет: получен / «Чистый финал» / уже был; число подсказок билет не отнимает', () => {
    expect(ticketLine({ ok: true, clean: false }, 2, fin).text).toBe('Золотой билет получен')
    expect(ticketLine({ ok: true, clean: true }, 0, fin).text).toMatch(/Чистый финал/)
    expect(ticketLine({ ok: false, reason: 'already' }, 1, fin).text).toMatch(/уже есть/)
    expect(ticketLine({ ok: true, clean: false }, 5, fin).text).toBe('Золотой билет получен')
    expect(ticketLine(null, 4, fin).text).toMatch(/не получилось/)
    expect(ticketLine(null, 1, fin).text).toMatch(/не получилось/)
  })
  it('не финал модуля — строки про билет нет', () => {
    expect(ticketLine({ ok: true }, 0, null)).toBeNull()
  })
  it('замечание Пита и самостоятельность', () => {
    expect(noteLine({ kind: 'article', word: 'a', count: 1 })).toMatch(/«a»/)
    expect(noteLine({ kind: 'assisted' })).toMatch(/повтори/)
    expect(noteLine(null)).toBeNull()
    expect(independenceLine([{ help: 0 }, { help: 2 }])).toBe('Без подсказок: 1 из 2')
    expect(independenceLine([])).toBeNull()
  })
})
