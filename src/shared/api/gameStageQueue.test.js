import { describe, it, expect, vi } from 'vitest'
import { queueGameStage, flushGameStageQueue, QUEUE_KEY, QUEUE_TTL_MS } from './gameStageQueue.js'

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
const me = async () => ({ user: { id: 'u1' } })
const items = [{ word: 'cat', outcome: 'good', events: {} }]
const list = store => JSON.parse(store.getItem(QUEUE_KEY) ?? '[]')

describe('очередь этапов игры без сети', () => {
  it('этап ложится в очередь один раз (тот же ключ игры и этап — не дублируется)', async () => {
    const store = mem()
    expect(await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 1000, session: me })).toBe(true)
    await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 2000, session: me })
    await queueGameStage({ gameId: 'g12345678', stage: 'phrases', items }, { store, now: 3000, session: me })
    expect(list(store).map(e => e.stage)).toEqual(['words', 'phrases'])
    expect(list(store)[0]).toMatchObject({ uid: 'u1', gameId: 'g12345678', at: 1000 })
  })
  it('гость и пустой этап в очередь не идут', async () => {
    const store = mem()
    expect(await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, session: async () => null })).toBe(false)
    expect(await queueGameStage({ gameId: 'g12345678', stage: 'words', items: [] }, { store, session: me })).toBe(false)
    expect(list(store)).toEqual([])
  })
  it('досылка: записано или «повтор — уже записан» — этап снимается', async () => {
    const store = mem()
    await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 1000, session: me })
    await queueGameStage({ gameId: 'g12345678', stage: 'boss', items }, { store, now: 1000, session: me })
    const send = vi.fn().mockResolvedValueOnce({ ok: true, written: 1 }).mockResolvedValueOnce({ ok: true, repeat: true })
    expect(await flushGameStageQueue({ store, now: 5000, session: me, send })).toEqual({ sent: 2, left: 0 })
    expect(send.mock.calls[0][0]).toEqual({ gameId: 'g12345678', stage: 'words', items })
    expect(store.getItem(QUEUE_KEY)).toBe(null)
  })
  it('сети всё ещё нет — этапы остаются, дальше не стучимся', async () => {
    const store = mem()
    await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 1000, session: me })
    await queueGameStage({ gameId: 'g12345678', stage: 'boss', items }, { store, now: 1000, session: me })
    const send = vi.fn(async () => { throw new Error('Failed to fetch') })
    expect(await flushGameStageQueue({ store, now: 5000, session: me, send })).toEqual({ sent: 0, left: 2 })
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('отказ сервера (отпуск, ошибка) — этап снимается: повтор ничего не изменит', async () => {
    const store = mem()
    await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 1000, session: me })
    expect(await flushGameStageQueue({ store, now: 5000, session: me, send: async () => ({ ok: false, reason: 'vacation' }) })).toEqual({ sent: 0, left: 0 })
  })
  it('чужой аккаунт не шлёт; запись старше двух дней пропадает', async () => {
    const store = mem()
    await queueGameStage({ gameId: 'g12345678', stage: 'words', items }, { store, now: 1000, session: me })
    const send = vi.fn(async () => ({ ok: true }))
    expect(await flushGameStageQueue({ store, now: 5000, session: async () => ({ user: { id: 'u2' } }), send })).toEqual({ sent: 0, left: 1 })
    expect(send).not.toHaveBeenCalled()
    expect(await flushGameStageQueue({ store, now: 1000 + QUEUE_TTL_MS + 1, session: me, send })).toEqual({ sent: 0, left: 0 })
    expect(list(store)).toEqual([])
  })
  it('битое хранилище не роняет', async () => {
    const store = mem(); store.setItem(QUEUE_KEY, '{не json')
    expect(await flushGameStageQueue({ store, session: me, send: vi.fn() })).toEqual({ sent: 0, left: 0 })
  })
})
