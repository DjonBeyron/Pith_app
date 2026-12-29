import { describe, it, expect, vi, beforeEach } from 'vitest'

const viewSession = vi.fn(), rpc = vi.fn(), select = vi.fn()
vi.mock('./supabase.js', () => ({ supabase: { rpc: (...a) => rpc(...a), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => select() }) }) }) } }))
vi.mock('./viewSession.js', () => ({ viewSession: () => viewSession() }))
vi.mock('../lib/debug.js', () => ({ dbg: () => {}, pLog: () => {} }))

import { loadIntro, saveIntro, beginIntroSession, introOffered, introDeclined, introPlaying, introAborted, introPlayed, introDone, resetIntroApi } from './introApi.js'
import { INTRO_KEY, readIntro, writeIntro, emptyIntro, markPlayed, markDone, toProfile, introDecision } from '../lib/intro/introState.js'

// Состояние знакомства: устройство + профиль. Гость — только устройство; при входе прогресс гостя уходит в профиль; «пройдено» из профиля главнее; нет миграции — мягкий отказ.
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
const T = Date.UTC(2026, 11, 28, 10)
const cols = s => Object.fromEntries(Object.entries(toProfile(s)).map(([k, v]) => [`intro_${k}`, v])) // колонки профиля и ответ RPC — имена с приставкой intro_
const row = s => ({ data: cols(s), error: null })

beforeEach(() => { vi.stubGlobal('localStorage', mem()); viewSession.mockReset(); rpc.mockReset(); select.mockReset(); resetIntroApi() })

describe('гость', () => {
  it('всё на устройстве: приглашение → игра → сыграно; сервер не зовётся', async () => {
    viewSession.mockResolvedValue(null)
    expect((await beginIntroSession(T)).visits).toBe(1)
    expect((await introOffered(T)).step).toBe('offered'); expect(introPlaying(T).step).toBe('playing')
    expect((await introPlayed({ mode: 'tap', mistakes: [{ word: 'meet' }] }, T)).step).toBe('played')
    expect(readIntro().result.mistakes[0].word).toBe('meet'); expect(JSON.parse(localStorage.getItem(INTRO_KEY)).owner).toBeNull()
    expect(rpc).not.toHaveBeenCalled(); expect(select).not.toHaveBeenCalled()
  })
  it('брошенная игра: снова приглашение, итога нет; «не сейчас» — отказ', async () => {
    viewSession.mockResolvedValue(null)
    await introOffered(T); introPlaying(T)
    expect(introAborted()).toMatchObject({ step: 'offered', result: null, playedAt: 0 })
    expect(await introDeclined(T)).toMatchObject({ step: 'none', declines: 1 })
  })
})

describe('вошедший', () => {
  it('перенос гостя: сыграно гостем, профиль пуст — прогресс уходит в профиль, состояние получает владельца', async () => {
    writeIntro(markPlayed(emptyIntro(), { mode: 'voice' }, T))
    viewSession.mockResolvedValue({ user: { id: 'u1' } }); select.mockResolvedValue(row(emptyIntro()))
    rpc.mockImplementation(async (_n, { p_state }) => ({ data: { ok: true, ...Object.fromEntries(Object.entries(p_state).map(([k, v]) => [`intro_${k}`, v])) }, error: null }))
    const s = await loadIntro()
    expect(s).toMatchObject({ step: 'played', owner: 'u1' }); expect(s.result.mode).toBe('voice')
    expect(rpc).toHaveBeenCalledTimes(1); expect(rpc.mock.calls[0][0]).toBe('set_intro_result'); expect(rpc.mock.calls[0][1].p_state.played_at).toBeTruthy()
  })
  it('«пройдено» из профиля главнее локального: устройство получает done и итог из профиля', async () => {
    writeIntro({ ...emptyIntro(), step: 'offered', lastOfferAt: T })
    viewSession.mockResolvedValue({ user: { id: 'u1' } }); select.mockResolvedValue(row(markDone(markPlayed(emptyIntro(), { mode: 'tap' }, T - 5000), T - 1000)))
    rpc.mockImplementation(async (_n, { p_state }) => ({ data: { ok: true, ...Object.fromEntries(Object.entries(p_state).map(([k, v]) => [`intro_${k}`, v])) }, error: null }))
    const s = await loadIntro()
    expect(s.step).toBe('done'); expect(s.result.mode).toBe('tap')
    expect(rpc.mock.calls.every(c => c[1].p_state.done_at)).toBe(true) // досылается только дата показа приглашения с устройства — «пройдено» при этом не теряется
    select.mockResolvedValue(row(s)); rpc.mockClear(); await loadIntro(); expect(rpc).not.toHaveBeenCalled() // сведено — повторная загрузка ничего не шлёт
    expect(introDecision(s, { now: T, existing: false, ready: { ok: true } })).toMatchObject({ offer: false, lock: false, reason: 'done' })
  })
  it('на устройстве состояние другого аккаунта — в профиль не идёт, берётся профиль', async () => {
    writeIntro({ ...markPlayed(emptyIntro(), { mode: 'tap' }, T), owner: 'other' })
    viewSession.mockResolvedValue({ user: { id: 'u1' } }); select.mockResolvedValue(row(emptyIntro()))
    const s = await loadIntro()
    expect(s).toMatchObject({ step: 'none', owner: 'u1', result: null }); expect(rpc).not.toHaveBeenCalled()
  })
  it('запись шага идёт в профиль; ответ сервера сводится обратно', async () => {
    viewSession.mockResolvedValue({ user: { id: 'u1' } })
    rpc.mockImplementation(async (_n, { p_state }) => ({ data: { ok: true, ...Object.fromEntries(Object.entries(p_state).map(([k, v]) => [`intro_${k}`, v])), intro_declines: 2 }, error: null }))
    const s = await introDeclined(T)
    expect(s).toMatchObject({ declines: 2, owner: 'u1' }); expect(readIntro().declines).toBe(2)
    expect((await introDone(T)).step).toBe('done')
  })
  it('миграция не применена: мягкий отказ — работаем с устройством, сервер больше не спрашиваем', async () => {
    viewSession.mockResolvedValue({ user: { id: 'u1' } })
    select.mockResolvedValue({ data: null, error: { code: '42703', message: 'column user_profiles.intro_done_at does not exist' } })
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.set_intro_result' } })
    expect((await loadIntro()).owner).toBe('u1')
    expect((await introOffered(T)).step).toBe('offered'); expect((await saveIntro(markPlayed(readIntro(), { mode: 'tap' }, T))).step).toBe('played')
    expect(select).toHaveBeenCalledTimes(1); expect(rpc).not.toHaveBeenCalled()
  })
  it('сбой сети и сбой сессии — не бросает, состояние с устройства', async () => {
    viewSession.mockRejectedValue(new Error('сеть'))
    expect((await introOffered(T)).step).toBe('offered')
    viewSession.mockResolvedValue({ user: { id: 'u1' } }); select.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } }); rpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } })
    expect((await loadIntro()).step).toBe('offered'); expect((await introDeclined(T)).declines).toBe(1)
  })
  it('поздний ответ сервера не стирает отметку, записанную на устройство, пока шёл запрос (уровень игры не применится второй раз)', async () => {
    writeIntro({ ...emptyIntro(), owner: 'u1' })
    viewSession.mockResolvedValue({ user: { id: 'u1' } })
    const echo = p_state => ({ data: { ok: true, ...Object.fromEntries(Object.entries(p_state).map(([k, v]) => [`intro_${k}`, v])) }, error: null })
    let release
    rpc.mockImplementationOnce((_n, { p_state }) => new Promise(r => { release = () => r(echo(p_state)) })).mockImplementation(async (_n, { p_state }) => echo(p_state))
    const slow = introPlayed({ mode: 'tap', signal: { type: 'intro', obs: [1] } }, T) // запрос «сыграно» завис
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    await saveIntro({ ...readIntro(), result: { ...readIntro().result, levelAt: 5, levelFor: 'u1' } }) // тем временем уровень учтён
    release(); await slow
    expect(readIntro().result).toMatchObject({ mode: 'tap', levelAt: 5, levelFor: 'u1' })
  })
})
