import { describe, it, expect } from 'vitest'
import {
  emptyIntro, normalizeIntro, introVisit, introDecision, markOffered, markDeclined, markPlaying, markAborted, markPlayed, markDone, patchResult, mergeIntro,
  toProfile, fromProfile, readIntro, writeIntro, hasProgress, isExistingLearner, cleanResult, INTRO_KEY, MAX_DECLINES, SESSION_GAP_MS, RESULT_MAX,
} from './introState.js'

const at = (day, h = 12) => new Date(2026, 11, day, h, 0, 0).getTime() // декабрь 2026, местное время
const READY = { ok: true }
const memStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }

describe('первое посещение и замок', () => {
  it('новому пользователю: приглашение и замок; игра не собирается или готовность ещё неизвестна — ни приглашения, ни замка', () => {
    const s = introVisit(emptyIntro(), at(1))
    expect(introDecision(s, { now: at(1), ready: READY })).toEqual({ offer: true, lock: true, manual: true, story: false, reason: null })
    expect(introDecision(s, { now: at(1), ready: { ok: false, why: 'unvoiced' } })).toMatchObject({ offer: false, lock: false, manual: false, reason: 'not_ready' })
    expect(introDecision(s, { now: at(1), ready: null })).toMatchObject({ offer: false, lock: false, reason: 'not_ready' })
  })
  it('действующий ученик: без приглашения и замка, только по желанию', () => {
    expect(introDecision(emptyIntro(), { now: at(1), ready: READY, existing: true })).toEqual({ offer: false, lock: false, manual: true, story: false, reason: 'existing' })
    expect(isExistingLearner({ memory: [{ word: 'a' }] })).toBe(true)
    expect(isExistingLearner({ startedIds: new Set(['m1']) })).toBe(true)
    expect(isExistingLearner({ doneLessons: new Set(), memory: [], startedIds: [] })).toBe(false)
  })
  it('перезагрузка в той же сессии замок не снимает; вторая сессия без игры — приглашение считается отказом, замка нет', () => {
    let s = markOffered(introVisit(emptyIntro(), at(1)), at(1))
    s = introVisit(s, at(1) + SESSION_GAP_MS - 1000)
    expect(s).toMatchObject({ step: 'offered', declines: 0, visits: 1 })
    expect(introDecision(s, { now: at(1), ready: READY }).lock).toBe(true)
    s = introVisit(s, at(1, 18))
    expect(s).toMatchObject({ step: 'none', declines: 1, visits: 2, lastDeclineAt: at(1) })
    expect(introDecision(s, { now: at(1, 18), ready: READY })).toMatchObject({ offer: false, lock: false, reason: 'later' })
    expect(introDecision(s, { now: at(2, 9), ready: READY })).toMatchObject({ offer: true, lock: false })
  })
  it('брошенная посреди игра: в этой сессии снова приглашение с замком, в следующей — отказ; продолжения нет', () => {
    let s = markPlaying(markOffered(introVisit(emptyIntro(), at(1)), at(1)), at(1))
    expect(s.step).toBe('playing')
    s = markAborted(s)
    expect(s.step).toBe('offered')
    expect(introDecision(s, { now: at(1), ready: READY })).toMatchObject({ offer: true, lock: true })
    const next = introVisit(markPlaying(s, at(1)), at(2))
    expect(next).toMatchObject({ step: 'none', declines: 1 })
    expect(introDecision(next, { now: at(2), ready: READY }).lock).toBe(false)
  })
})

describe('расписание повторов после «не сейчас»', () => {
  it('отказ — без замка; повтор на следующий день, потом ещё через день, потом только вручную', () => {
    let s = markDeclined(markOffered(introVisit(emptyIntro(), at(1)), at(1)), at(1, 13))
    expect(introDecision(s, { now: at(1, 23), ready: READY })).toMatchObject({ offer: false, lock: false, manual: true, reason: 'later' })
    expect(introDecision(s, { now: at(2, 0), ready: READY })).toMatchObject({ offer: true, lock: false, reason: null }) // следующий календарный день, а не 24 часа
    s = markDeclined(markOffered(introVisit(s, at(2)), at(2)), at(2))
    expect(s.declines).toBe(2)
    expect(introDecision(s, { now: at(2, 20), ready: READY }).offer).toBe(false)
    expect(introDecision(s, { now: at(3, 8), ready: READY }).offer).toBe(true)
    s = markDeclined(markOffered(introVisit(s, at(3)), at(3)), at(3))
    expect(s.declines).toBe(MAX_DECLINES)
    expect(introDecision(s, { now: at(20), ready: READY })).toEqual({ offer: false, lock: false, manual: true, story: false, reason: 'manual' })
  })
  it('показанное после отказа приглашение остаётся на экране до ответа (в той же сессии)', () => {
    let s = markDeclined(markOffered(emptyIntro(), at(1)), at(1))
    s = markOffered(introVisit(s, at(2)), at(2))
    expect(s).toMatchObject({ step: 'offered', offers: 2 })
    expect(introDecision(s, { now: at(2), ready: READY })).toMatchObject({ offer: true, lock: false })
  })
})

describe('игра сыграна и пройдена', () => {
  it('сыграно — ждёт рассказа во вкладке (story), приглашения и замка нет; пройдено — ничего не предлагаем', () => {
    const played = markPlayed(markPlaying(emptyIntro(), at(1)), { mode: 'tap', mistakes: [{ word: 'meet' }] }, at(1))
    expect(played).toMatchObject({ step: 'played', playedAt: at(1), result: { mode: 'tap' } })
    expect(introDecision(played, { now: at(1), ready: READY })).toEqual({ offer: false, lock: false, manual: false, story: true, reason: 'played' })
    expect(introVisit(played, at(5)).step).toBe('played') // рассказ ждёт и в следующей сессии, отказом не становится
    const done = markDone(played, at(1, 13))
    expect(done).toMatchObject({ step: 'done', doneAt: at(1, 13), playedAt: at(1) })
    expect(introDecision(done, { now: at(9), ready: READY })).toMatchObject({ offer: false, lock: false, manual: true, reason: 'done' })
  })
  it('пройденное не откатывается ни приглашением, ни отказом, ни новой игрой', () => {
    const done = markDone(markPlayed(emptyIntro(), { a: 1 }, at(1)), at(1))
    for (const f of [s => markOffered(s, at(2)), s => markDeclined(s, at(2)), s => markPlaying(s, at(2)), markAborted, s => markPlayed(s, { a: 2 }, at(2))]) expect(f(done)).toEqual(done)
  })
  it('итог: слишком длинный не хранится; patchResult дополняет', () => {
    expect(cleanResult({ big: 'x'.repeat(RESULT_MAX) })).toBeNull()
    expect(cleanResult([1])).toBeNull()
    const s = patchResult(markPlayed(emptyIntro(), { mode: 'voice' }, at(1)), { seededAt: 5 })
    expect(s.result).toEqual({ mode: 'voice', seededAt: 5 })
  })
})

describe('перенос гостя и сведение с профилем', () => {
  it('«пройдено» из профиля главнее локального: шаг, даты и итог — из профиля', () => {
    const local = markPlayed(markDeclined(emptyIntro(), at(1)), { who: 'guest' }, at(2))
    const remote = fromProfile({ intro_done_at: new Date(at(1)).toISOString(), intro_played_at: new Date(at(1)).toISOString(), intro_declines: 0, intro_result: { who: 'profile' } })
    const m = mergeIntro(local, remote, 'u1')
    expect(m).toMatchObject({ owner: 'u1', step: 'done', doneAt: at(1), result: { who: 'profile' }, declines: 1 })
  })
  it('гость сыграл, профиль пуст — прогресс гостя уходит в профиль; отказы и даты — по максимуму', () => {
    const local = markPlayed(markDeclined(markDeclined(emptyIntro(), at(1)), at(2)), { who: 'guest' }, at(3))
    const m = mergeIntro(local, fromProfile({ intro_declines: 1, intro_skipped_at: new Date(at(4)).toISOString() }), 'u1')
    expect(m).toMatchObject({ step: 'played', playedAt: at(3), declines: 2, lastDeclineAt: at(4), result: { who: 'guest' }, owner: 'u1' })
    expect(toProfile(m)).toMatchObject({ declines: 2, played_at: new Date(at(3)).toISOString(), done_at: null, result: { who: 'guest' } })
  })
  it('в профиле сыграно на другом устройстве — здесь тоже «ждёт рассказа»; приглашение живёт только на устройстве', () => {
    const remote = fromProfile({ intro_played_at: new Date(at(2)).toISOString(), intro_result: { x: 1 } })
    expect(mergeIntro(markOffered(emptyIntro(), at(3)), remote)).toMatchObject({ step: 'played', playedAt: at(2), result: { x: 1 } })
    expect(mergeIntro(markOffered(emptyIntro(), at(3)), fromProfile({ intro_declines: 1 }))).toMatchObject({ step: 'offered', declines: 1 })
  })
  it('toProfile ↔ fromProfile сохраняют шаг, отказы и даты; hasProgress', () => {
    const s = markDone(markPlayed(markDeclined(markOffered(emptyIntro(), at(1)), at(1)), { k: 1 }, at(2)), at(2, 13))
    const p = toProfile(s)
    const back = fromProfile({ intro_declines: p.declines, intro_offered_at: p.offered_at, intro_skipped_at: p.skipped_at, intro_played_at: p.played_at, intro_done_at: p.done_at, intro_result: p.result })
    expect(back).toMatchObject({ step: 'done', declines: 1, lastOfferAt: at(1), lastDeclineAt: at(1), playedAt: at(2), doneAt: at(2, 13), result: { k: 1 } })
    expect(hasProgress(emptyIntro())).toBe(false)
    expect(hasProgress(markOffered(emptyIntro(), at(1)))).toBe(true)
    expect(fromProfile(null)).toEqual(emptyIntro())
  })
})

describe('хранилище', () => {
  it('пишет и читает ключ pithy_intro_v1; мусор и отсутствие — пустое состояние', () => {
    const st = memStore()
    expect(readIntro(st)).toEqual(emptyIntro())
    writeIntro(markDeclined(emptyIntro(), at(1)), st)
    expect(JSON.parse(st.getItem(INTRO_KEY))).toMatchObject({ v: 1, declines: 1 })
    expect(readIntro(st)).toMatchObject({ declines: 1, lastDeclineAt: at(1) })
    st.setItem(INTRO_KEY, '{не json')
    expect(readIntro(st)).toEqual(emptyIntro())
    expect(readIntro(null)).toEqual(emptyIntro())
    expect(normalizeIntro({ step: 'bogus', declines: -3, doneAt: 'x' })).toEqual(emptyIntro())
  })
})
