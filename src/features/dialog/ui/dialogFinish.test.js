import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  getProfile: vi.fn(), completeLesson: vi.fn(), bump: vi.fn(), award: vi.fn(), refresh: vi.fn(), firstDay: vi.fn(),
}))
vi.mock('../../../shared/api/profileApi.js', () => ({ getProfile: m.getProfile, completeLesson: m.completeLesson }))
vi.mock('../../../shared/api/streakApi.js', () => ({ bumpStreakOnLesson: m.bump }))
vi.mock('../../../shared/api/ticketApi.js', () => ({ awardModuleTicket: m.award }))
vi.mock('../../../shared/api/profileCache.js', () => ({ refreshProfile: m.refresh }))
vi.mock('../../streak/firstDaySignal.js', () => ({ markFirstDay: m.firstDay }))

import { finishDialog } from './dialogFinish.js'
import { ticketLine, noteLine, independenceLine } from './dialogResultText.js'

beforeEach(() => {
  Object.values(m).forEach(f => f.mockReset())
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
  it('гость: на сервер ничего не уходит', async () => {
    m.getProfile.mockResolvedValue(null)
    const r = await finishDialog({ lessonId: 'L1', finalTicket: { moduleId: 'M1' } })
    expect(r).toEqual({ guest: true, awarded: 0, ticket: null })
    expect(m.completeLesson).not.toHaveBeenCalled()
    expect(m.award).not.toHaveBeenCalled()
  })
  it('без lessonId (предпросмотр) начислений нет', async () => {
    const r = await finishDialog({ finalTicket: null })
    expect(m.completeLesson).not.toHaveBeenCalled()
    expect(r.awarded).toBe(0)
  })
  it('сбой сети не бросает — итог помечен failed', async () => {
    m.completeLesson.mockRejectedValue(new Error('net'))
    expect(await finishDialog({ lessonId: 'L1' })).toMatchObject({ awarded: 0, failed: true })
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
    expect(independenceLine([{ help: 0 }, { help: 2 }])).toBe('Сам(а), без подсказок: 1 из 2')
    expect(independenceLine([])).toBeNull()
  })
})
