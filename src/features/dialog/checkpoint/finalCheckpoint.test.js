import { describe, it, expect, beforeEach, vi } from 'vitest'

const store = new Map()
vi.stubGlobal('localStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) })

const { checkpointKey, readCheckpoint, saveCheckpoint, clearCheckpoint, entryOf, checkpointStore, CHECKPOINT_TTL_MS } = await import('./finalCheckpoint.js')
const key = checkpointKey({ userId: 'u', lessonId: 'L', visit: 1 })

beforeEach(() => store.clear())

describe('чекпойнт финала: хранилище', () => {
  it('ключ: пользователь (гость), урок или модуль, визит; предпросмотр — без чекпойнта', () => {
    expect(key).toBe('u|L|1')
    expect(checkpointKey({ moduleId: 'M', visit: 2 })).toBe('guest|m:M|2')
    expect(checkpointKey({ userId: 'u' })).toBeNull()
    saveCheckpoint(null, { seen: true })
    expect(store.size).toBe(0)
  })
  it('поля дописываются, устаревает через сутки после последней записи, стирается', () => {
    saveCheckpoint(key, { seen: true }, 1000)
    saveCheckpoint(key, { lessonDone: true }, 2000)
    expect(readCheckpoint(key, 2000 + CHECKPOINT_TTL_MS - 1)).toMatchObject({ seen: true, lessonDone: true })
    expect(readCheckpoint(key, 2000 + CHECKPOINT_TTL_MS)).toBeNull()
    clearCheckpoint(key, 2000)
    expect(readCheckpoint(key, 2000)).toBeNull()
  })
  it('битое хранилище не роняет', () => {
    store.set('pithy_final_cp_v1', '{')
    expect(readCheckpoint(key)).toBeNull()
    expect(checkpointStore(key).entry.stage).toBe('intro')
  })
})

describe('чекпойнт финала: какой этап открыть', () => {
  it('нет записи или только «урок оплачен» — с начала', () => {
    expect(entryOf(null)).toMatchObject({ stage: 'intro', history: false, paused: false, lessonDone: false })
    expect(entryOf({ started: true }).history).toBe(false)
  })
  it('репетиция на середине — продолжить с шага', () => {
    expect(entryOf({ seen: true, stage: 'lesson', resume: { step: 2 } })).toMatchObject({ stage: 'intro', history: true, paused: true, resume: { step: 2 } })
  })
  it('репетиция пройдена (ушли из кафе) — чат историей, репетицию не повторять', () => {
    expect(entryOf({ seen: true, stage: 'cafe', lessonDone: true, resume: { step: 2 } })).toMatchObject({ stage: 'intro', history: true, paused: false, resume: null, lessonDone: true })
  })
  it('итог не начислен — сразу разбор', () => {
    const unpaid = { args: { lessonId: 'L' }, summary: {}, log: [] }
    expect(entryOf({ stage: 'unpaid', unpaid })).toMatchObject({ stage: 'outro', history: true, unpaid })
  })
})
