import { describe, it, expect, vi } from 'vitest'
import { stageOf, capTap, stageDelta, pushRaceStage } from './raceStageWrite.js'
import { newGameId } from '../../shared/api/gameStageApi.js'
import { cardsShownToday } from '../../shared/lib/memory/dailyPick.js'
import { weekSummary } from '../learn/learnView.js'

const o = (word, outcome, extra = {}) => ({ word, outcome, acc: 90, passes: 2, ...extra })
const quiet = () => {}

describe('этапы записи игры', () => {
  it('stageOf: проходы A и B — один этап, итог — final, прочее — null', () => {
    expect(stageOf({ type: 'student', act: 'sprint' })).toBe('words')
    expect(stageOf({ type: 'announce', act: 'catch' })).toBe('words')
    expect(stageOf({ type: 'student', act: 'phrases' })).toBe('phrases')
    expect(stageOf({ type: 'student', act: 'boss' })).toBe('boss')
    expect(stageOf({ type: 'summary' })).toBe('final')
    expect(stageOf({ type: 'announce', act: 'climb' })).toBeNull()
    expect(stageOf(null)).toBeNull()
  })
  it('ключ игры годится серверу (8…64 знака) и не повторяется', () => {
    const a = newGameId(), b = newGameId()
    expect(a.length).toBeGreaterThanOrEqual(8)
    expect(a.length).toBeLessThanOrEqual(64)
    expect(a).not.toBe(b)
  })
  it('capTap: «Пальцами» шаг вверх не двигает', () => {
    const src = { cat: o('cat', 'good'), dog: o('dog', 'again'), fox: o('fox', 'hard') }
    expect(capTap(src, false)).toBe(src)
    const out = capTap(src, true)
    expect([out.cat.outcome, out.dog.outcome, out.fox.outcome]).toEqual(['hard', 'again', 'hard'])
    expect(out.cat.tap).toBe(true)
  })
  it('stageDelta: новое слово и ухудшение до again; лучший исход задним числом не шлём', () => {
    const sent = { cat: 'good', dog: 'again', fox: 'hard' }
    const now = { cat: o('cat', 'hard'), dog: o('dog', 'good'), fox: o('fox', 'again'), owl: o('owl', 'good') }
    expect(Object.keys(stageDelta(sent, now))).toEqual(['fox', 'owl'])
    expect(stageDelta({}, {})).toEqual({})
  })
})

describe('pushRaceStage', () => {
  const outcomes = { cat: o('cat', 'good'), dog: o('dog', 'again', { tap: true }) }
  it('один запрос на этап: слова, XP и серия с сервера', async () => {
    const send = vi.fn(async () => ({ ok: true, xp: 2, xp_today: 20, xp_cap: 20, written: 2, streak: { streak: 4 } }))
    const fallback = vi.fn()
    const r = await pushRaceStage({ gameId: 'g12345678', stage: 'words', outcomes, send, fallback, log: quiet })
    expect(send).toHaveBeenCalledWith({ gameId: 'g12345678', stage: 'words', items: [
      { word: 'cat', outcome: 'good', events: { acc: 90, passes: 2 } }, { word: 'dog', outcome: 'again', events: { acc: 90, passes: 2, tap: true } }] })
    expect(fallback).not.toHaveBeenCalled()
    expect(r).toEqual({ ok: true, server: true, xp: 2, streak: { streak: 4 }, capped: true, written: 2 })
  })
  it('повтор этапа XP второй раз не считает', async () => {
    const r = await pushRaceStage({ gameId: 'g12345678', stage: 'words', outcomes, send: async () => ({ ok: true, xp: 2, repeat: true, written: 2 }), log: quiet })
    expect(r.xp).toBe(0)
  })
  it('гость, нет миграции, сбой сети — по слову, без XP', async () => {
    for (const send of [async () => ({ ok: false, reason: 'guest' }), async () => ({ ok: false, reason: 'no_rpc' }), async () => { throw new Error('сеть') }]) {
      const fallback = vi.fn(async () => ({ ok: 2, failed: 0 }))
      const r = await pushRaceStage({ gameId: 'g12345678', stage: 'final', outcomes, send, fallback, log: quiet })
      expect(fallback).toHaveBeenCalledTimes(1)
      expect(fallback.mock.calls[0][0].outcomes).toBe(outcomes)
      expect(r).toMatchObject({ ok: true, server: false, xp: 0, written: 2 })
    }
  })
  it('отпуск — ничего не пишем; пустой этап — без запроса', async () => {
    const fallback = vi.fn(), send = vi.fn(async () => ({ ok: false, reason: 'vacation' }))
    expect(await pushRaceStage({ gameId: 'g12345678', stage: 'words', outcomes, send, fallback, log: quiet })).toMatchObject({ ok: false, written: 0 })
    expect(fallback).not.toHaveBeenCalled()
    send.mockClear()
    expect(await pushRaceStage({ gameId: 'g12345678', stage: 'boss', outcomes: {}, send, fallback, log: quiet })).toMatchObject({ ok: true, written: 0 })
    expect(send).not.toHaveBeenCalled()
  })
})

describe('игра в учёте дня и недели', () => {
  const at = '2026-12-02T10:00:00'
  it('бюджет дня: слово игры стоит как его карточки (слабое — 2, крепкое — 1)', () => {
    const reviews = [{ source: 'game', step_before: 1, created_at: at, events: { acc: 90 } }, { source: 'game', step_before: 4, created_at: at }, { source: 'feed_catch', created_at: at }]
    expect(cardsShownToday(reviews, '2026-12-02')).toBe(3)
    expect(cardsShownToday(reviews, '2026-12-03')).toBe(0)
  })
  it('итоги недели считают игру', () => {
    const w = weekSummary([{ source: 'game', word: 'cat', step_before: 1, step_after: 2, created_at: at }], '2026-12-02')
    expect(w).toMatchObject({ days: 1, words: 1, grew: 1 })
  })
})
