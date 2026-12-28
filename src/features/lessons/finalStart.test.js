import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map()
vi.stubGlobal('localStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) })
vi.mock('../../shared/api/profileApi.js', () => ({ startLesson: vi.fn() }))
const { finalStartApi, finalStarted } = await import('./finalStart.js')
const { finalRewards, findFinalModule } = await import('./finalModule.js')

beforeEach(() => store.clear())

describe('старт финала с чекпойнтом', () => {
  it('повторный вход не зовёт start_lesson (энергия не списывается второй раз)', async () => {
    const api = vi.fn().mockResolvedValue({ ok: true, energy: 3 })
    await finalStartApi('u', true, api)('L')
    expect(finalStarted('u', 'L')).toBe(true)
    expect(await finalStartApi('u', true, api)('L')).toMatchObject({ ok: true, resumed: true })
    expect(api).toHaveBeenCalledTimes(1)
  })
  it('сбой сети, отказ и обычный урок «стартовавшими» не считаются', async () => {
    for (const res of [{ ok: true }, { ok: true, timedOut: true }, { ok: false, reason: 'no_energy' }]) await finalStartApi('u', true, async () => res)('L')
    expect(finalStarted('u', 'L')).toBe(false)
    const api = vi.fn()
    expect(finalStartApi('u', false, api)).toBe(api)
  })
})

describe('что положено за финал по ссылке', () => {
  const rows = [{ id: 'P', is_pro: true, lesson_ids: ['a', 'L'] }, { id: 'M', lesson_ids: ['s', 'L'] }]
  it('модуль находится по последнему уроку, билет и визиты — как из схемы', async () => {
    const module = await findFinalModule('L', async () => rows)
    expect(finalRewards({ lessonId: 'L', user: {}, module })).toEqual({ moduleId: 'M', finalTicket: { moduleId: 'M' } })
    expect(await findFinalModule('s', async () => rows)).toBeNull()
  })
  it('гостю и не последнему уроку — ничего; про-модуль без билета', () => {
    const module = { id: 'M', lessonIds: ['s', 'L'] }
    expect(finalRewards({ lessonId: 'L', user: null, module })).toEqual({ moduleId: null, finalTicket: null })
    expect(finalRewards({ lessonId: 's', user: {}, module }).moduleId).toBeNull()
    expect(finalRewards({ lessonId: 'L', user: {}, module: { ...module, isPro: true } })).toEqual({ moduleId: 'M', finalTicket: null })
  })
})
