import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { emptyLevel } from './levelModel.js'

// Сигнал не из журнала (итог игры-знакомства) и итог чтения профиля уровня (levelSync) — этап 5 знакомства
const store = new Map()
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() }
globalThis.window = new EventTarget()
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
vi.mock('../analytics/track.js', () => ({ onTrack: () => () => {} }))
const api = vi.hoisted(() => ({ loadLevelProfile: vi.fn(), saveLevelProfile: vi.fn() }))
vi.mock('../../api/levelApi.js', () => api)

const feed = await import('./levelFeed.js')
const { loadLevel, saveLevel } = await import('./levelStore.js')

const INTRO = { type: 'intro', obs: [{ axis: 'vocab', at: 0.4, ok: false, weight: 0.8 }, { axis: 'ear', at: 0.4, ok: false, weight: 0.56 }] }
const withObs = () => ({ ...emptyLevel(), ear: { level: 0.7, sigma: 0.2, n: 3 }, vocab: { level: 0.6, sigma: 0.2, n: 3 } })

beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); feed._resetLevelFeed()
  api.loadLevelProfile.mockReset().mockResolvedValue(emptyLevel()); api.saveLevelProfile.mockReset().mockResolvedValue(true)
})
afterEach(() => { feed._resetLevelFeed(); vi.useRealTimers() })

describe('applyLevelSignal', () => {
  it('гость: уровень сдвинулся, записан на устройство, подписчик уведомлён; сервер не зовётся', async () => {
    await feed.startLevelTracking()
    const seen = vi.fn(); feed.subscribeLevel(seen)
    expect(feed.applyLevelSignal(INTRO)).toBe(true)
    expect(feed.getLevel().ear.level).toBeLessThan(0.5); expect(loadLevel().vocab.level).toBeLessThan(0.5)
    expect(seen).toHaveBeenCalledTimes(1); expect(api.saveLevelProfile).not.toHaveBeenCalled()
  })
  it('вошедший: на сервер сразу, не дожидаясь 20 с; второй записи по таймеру нет', async () => {
    await feed.startLevelTracking({ userId: 'u1' })
    feed.applyLevelSignal(INTRO)
    expect(api.saveLevelProfile).toHaveBeenCalledTimes(1)
    expect(api.saveLevelProfile.mock.calls[0][0].ear.level).toBeLessThan(0.5)
    await vi.advanceTimersByTimeAsync(feed.SERVER_SAVE_MS + 1000)
    expect(api.saveLevelProfile).toHaveBeenCalledTimes(1)
  })
  it('пустой сигнал уровень не трогает', async () => {
    await feed.startLevelTracking()
    expect(feed.applyLevelSignal({ type: 'intro', obs: [] })).toBe(false); expect(feed.getLevel().ear.n).toBe(0)
  })
})

describe('levelSync — чем кончилось чтение профиля', () => {
  it('гость — local', async () => { await feed.startLevelTracking(); expect(await feed.levelSync('')).toBe('local') })
  it('вошёл, профиль пуст, на устройстве есть наблюдения гостя — carried (уровень гостя ушёл в профиль)', async () => {
    saveLevel(withObs())
    api.loadLevelProfile.mockResolvedValueOnce(withObs()) // гостю API отдаёт уровень устройства
    await feed.startLevelTracking()
    await feed.setLevelUser('u1')
    expect(api.saveLevelProfile).toHaveBeenCalledTimes(1)
    expect(await feed.levelSync('u1')).toBe('carried'); expect(feed.getLevel().ear.n).toBe(3)
  })
  it('вошёл, в профиле уровень уже есть — fetched (уровень гостя отброшен)', async () => {
    saveLevel(withObs())
    api.loadLevelProfile.mockResolvedValueOnce(withObs())
    await feed.startLevelTracking()
    api.loadLevelProfile.mockResolvedValue({ ...emptyLevel(), ear: { level: 0.3, sigma: 0.1, n: 1 }, vocab: { level: 0.3, sigma: 0.1, n: 1 } })
    await feed.setLevelUser('u1')
    expect(await feed.levelSync('u1')).toBe('fetched'); expect(feed.getLevel().ear.level).toBe(0.3)
  })
  it('пока профиль читается — ждёт его; про другого пользователя — null', async () => {
    let release
    await feed.startLevelTracking()
    api.loadLevelProfile.mockImplementationOnce(() => new Promise(r => { release = () => r(emptyLevel()) }))
    const login = feed.setLevelUser('u1')
    const asked = feed.levelSync('u1')
    expect(await feed.levelSync('u2')).toBeNull()
    release(); await login
    expect(await asked).toBe('fetched')
  })
})
