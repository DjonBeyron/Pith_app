import { describe, it, expect } from 'vitest'
import { isTornLine } from './sceneLineRetry.js'

describe('сорванная реплика кружка', () => {
  it('файл есть, а реплика кончилась быстрее четверти плана — сорвана (журнал: 29–74 мс при плане 1630 мс)', () => {
    expect(isTornLine({ elapsedMs: 74, plannedMs: 1630, hasFile: true })).toBe(true)
    expect(isTornLine({ elapsedMs: 400, plannedMs: 1630, hasFile: true })).toBe(true)
  })
  it('обычный конец, реплика без файла и уже повторённая — нет', () => {
    expect(isTornLine({ elapsedMs: 1700, plannedMs: 1630, hasFile: true })).toBe(false)
    expect(isTornLine({ elapsedMs: 420, plannedMs: 1630, hasFile: true })).toBe(false)
    expect(isTornLine({ elapsedMs: 10, plannedMs: 1630, hasFile: false })).toBe(false)
    expect(isTornLine({ elapsedMs: 10, plannedMs: 1630, hasFile: true, retried: true })).toBe(false)
  })
})
