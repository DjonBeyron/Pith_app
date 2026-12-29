import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

const viewSession = vi.fn(), rpc = vi.fn()
vi.mock('../../shared/api/supabase.js', () => ({ supabase: { rpc: (...a) => rpc(...a) } }))
vi.mock('../../shared/api/viewSession.js', () => ({ viewSession: () => viewSession() }))
vi.mock('../../shared/lib/debug.js', () => ({ dbg: () => {}, pLog: () => {} }))
vi.mock('../../shared/api/introApi.js', () => ({ saveIntro: vi.fn(async s => s) }))
vi.mock('../../shared/api/profileCache.js', () => ({ refreshProfile: vi.fn(async () => null) }))
vi.mock('./introEvents.js', () => ({ trackIntro: vi.fn() }))

import { INTRO_XP_CAP, seenXp, grantedXp, xpPending } from '../../shared/lib/intro/introXp.js'
import { claimIntroXp, resetIntroXpApi } from '../../shared/api/introXpApi.js'
import { syncIntroXp, resetIntroXpSync } from './introXpSync.js'
import { trackIntro } from './introEvents.js'
import { readIntro, writeIntro, emptyIntro, markPlayed, markDone, mergeIntro } from '../../shared/lib/intro/introState.js'
import { introOutcome } from '../pitrace/intro/introOutcome.js'
import IntroXpRow from '../pitrace/intro/IntroXpRow.jsx'
import MemoryStory from '../learn/MemoryStory.jsx'

// XP за игру-знакомство (решение владельца 2026-12-29): что человек видел на счётчике игры, то и получает — один раз, с потолком,
// начисляет сервер (claim_intro_xp). Гостю — когда войдёт. Не начислено — экран ничего не обещает.
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
const played = (result = {}, owner = null) => ({ ...markPlayed(emptyIntro(), { mode: 'tap', xp: 28, ...result }, 1000), owner })
const deps = (res = { xp: 28, repeat: false }) => ({ claim: vi.fn(async () => res), save: vi.fn(async s => s), refresh: vi.fn(async () => null) })
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')

beforeEach(() => { vi.stubGlobal('localStorage', mem()); viewSession.mockReset(); rpc.mockReset(); resetIntroXpApi(); resetIntroXpSync(); trackIntro.mockClear() })

describe('сколько XP показал счётчик игры (introOutcome)', () => {
  const ladder = ['a', 'b', 'c'].map(w => ({ text: w, translation: `п-${w}`, level: 'A1', step: 1 }))
  const res = hits => ({ weak: ladder.map((w, i) => ({ text: w.text, acc: { pct: 90, a: { first: [{ hit: hits[i][0], miss: !hits[i][0], ms: 900 }] }, b: { first: [{ hit: hits[i][1], miss: !hits[i][1], ms: 900 }] } } })) })
  it('2 XP за каждую принятую пилюлю двух проходов', () => {
    expect(introOutcome(res([[true, true], [true, true], [true, true]]), ladder, { tap: true }).xp).toBe(12)
    expect(introOutcome(res([[true, false], [false, false], [true, true]]), ladder, { tap: true }).xp).toBe(6)
    expect(introOutcome(res([[false, false], [false, false], [false, false]]), ladder, { tap: true }).xp).toBe(0)
  })
  it('счётчик показал больше (пилюли «Допроса у Мии») — берём показание счётчика; меньше — не ниже принятых слов; потолок', () => {
    const r = res([[true, true], [true, false], [true, true]])
    expect(introOutcome(r, ladder, { tap: true, hud: 16 }).xp).toBe(16)
    expect(introOutcome(r, ladder, { tap: true, hud: 4 }).xp).toBe(10)
    expect(introOutcome(r, ladder, { tap: true, hud: 9999 }).xp).toBe(INTRO_XP_CAP)
    expect(introOutcome(r, ladder, { tap: true, hud: NaN }).xp).toBe(10)
  })
})

describe('когда просить сервер (xpPending)', () => {
  it('гость — никогда: число ждёт в итоге на устройстве', () => { expect(xpPending(played())).toBe(false); expect(seenXp(played())).toBe(28) })
  it('вошедший с неначисленным итогом — да; уже начислено, ноль на счётчике, игра не сыграна, чужой итог — нет', () => {
    expect(xpPending(played({}, 'u1'), 'u1')).toBe(true)
    expect(xpPending(markDone(played({}, 'u1'), 2000), 'u1')).toBe(true)
    expect(xpPending(played({ xpGot: 28 }, 'u1'), 'u1')).toBe(false)
    expect(xpPending(played({ xp: 0 }, 'u1'), 'u1')).toBe(false)
    expect(xpPending({ ...emptyIntro(), owner: 'u1' }, 'u1')).toBe(false)
    expect(xpPending(played({}, 'u2'), 'u1')).toBe(false); expect(xpPending(played(), 'u1')).toBe(false) // итог ещё не сведён с профилем
  })
  it('гость вошёл: его итог переходит аккаунту и ждёт начисления', () => expect(xpPending(mergeIntro(played(), emptyIntro(), 'u1'), 'u1')).toBe(true))
  it('grantedXp: null, пока сервер не ответил; число — когда начислено (в том числе 0)', () => {
    expect(grantedXp(played())).toBeNull(); expect(grantedXp(played({ xpGot: 28 }))).toBe(28); expect(grantedXp(played({ xpGot: 0 }))).toBe(0)
  })
  it('показание счётчика выше потолка на сервер не уходит', () => expect(seenXp(played({ xp: 500 }))).toBe(INTRO_XP_CAP))
})

describe('claimIntroXp — запрос к серверу', () => {
  it('гость сервер не зовёт', async () => { viewSession.mockResolvedValue(null); expect(await claimIntroXp(28)).toBeNull(); expect(rpc).not.toHaveBeenCalled() })
  it('начислено / было начислено раньше', async () => {
    viewSession.mockResolvedValue({ user: { id: 'u1' } })
    rpc.mockResolvedValueOnce({ data: { ok: true, xp: 28, repeat: false }, error: null }).mockResolvedValueOnce({ data: { ok: true, xp: 28, repeat: true }, error: null })
    expect(await claimIntroXp(28.9)).toEqual({ xp: 28, repeat: false }); expect(rpc).toHaveBeenCalledWith('claim_intro_xp', { p_xp: 28 })
    expect(await claimIntroXp(40)).toEqual({ xp: 28, repeat: true })
  })
  it('«сыграно» ещё не дошло до сервера — подождать', async () => {
    viewSession.mockResolvedValue({ user: { id: 'u1' } }); rpc.mockResolvedValue({ data: { ok: false, reason: 'not_played' }, error: null })
    expect(await claimIntroXp(28)).toEqual({ wait: true })
  })
  it('сервер без миграции — мягко: null и больше не спрашиваем; сбой сети и исключение — null', async () => {
    viewSession.mockResolvedValue({ user: { id: 'u1' } })
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.claim_intro_xp' } })
    expect(await claimIntroXp(28)).toBeNull(); expect(await claimIntroXp(28)).toBeNull(); expect(rpc).toHaveBeenCalledTimes(1)
    resetIntroXpApi(); rpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } }); expect(await claimIntroXp(28)).toBeNull()
    rpc.mockRejectedValue(new Error('сеть')); expect(await claimIntroXp(28)).toBeNull()
  })
})

describe('syncIntroXp — один раз', () => {
  it('вошедший: сервер начислил — отметка xpGot на устройстве и в профиле, событие журнала, профиль обновлён; повторный вызов сервер не зовёт', async () => {
    writeIntro(played({}, 'u1'))
    const d = deps()
    const s = await syncIntroXp('u1', { deps: d })
    expect(d.claim).toHaveBeenCalledWith(28); expect(s.result.xpGot).toBe(28); expect(readIntro().result.xpGot).toBe(28)
    expect(d.save).toHaveBeenCalledTimes(1); expect(trackIntro).toHaveBeenCalledWith('xp', { xp: 28 })
    await Promise.resolve(); expect(d.refresh).toHaveBeenCalledTimes(1)
    expect(await syncIntroXp('u1', { deps: d })).toBeNull(); expect(d.claim).toHaveBeenCalledTimes(1)
  })
  it('сервер срезал до потолка или начислил раньше на другом устройстве — пишем то, что начислено на самом деле; второго события нет', async () => {
    writeIntro(played({ xp: 44 }, 'u1'))
    const d = deps({ xp: 20, repeat: true })
    expect((await syncIntroXp('u1', { deps: d })).result.xpGot).toBe(20)
    expect(trackIntro).not.toHaveBeenCalled(); expect(d.refresh).not.toHaveBeenCalled()
  })
  it('гость — ничего; вошёл — начисляется перенесённое', async () => {
    writeIntro(played())
    const d = deps()
    expect(await syncIntroXp(null, { deps: d })).toBeNull(); expect(d.claim).not.toHaveBeenCalled()
    writeIntro(mergeIntro(readIntro(), emptyIntro(), 'u1'))
    expect((await syncIntroXp('u1', { deps: d })).result.xpGot).toBe(28)
  })
  it('не вышло (нет сети, нет миграции) — отметки нет, ничего не обещаем, в этой сессии больше не пробуем', async () => {
    writeIntro(played({}, 'u1'))
    const d = deps(null)
    expect(await syncIntroXp('u1', { deps: d })).toBeNull(); expect(await syncIntroXp('u1', { deps: d })).toBeNull()
    expect(d.claim).toHaveBeenCalledTimes(1); expect(grantedXp(readIntro())).toBeNull(); expect(d.save).not.toHaveBeenCalled()
  })
  it('сервер ещё не знает, что игра сыграна, — спросим при следующем изменении состояния', async () => {
    writeIntro(played({}, 'u1'))
    const d = { ...deps({ wait: true }), waitMs: 1 }
    expect(await syncIntroXp('u1', { deps: d })).toBeNull(); expect(d.claim).toHaveBeenCalledTimes(2) // спросили, подождали, спросили ещё раз
    d.claim.mockResolvedValueOnce({ wait: true }).mockResolvedValueOnce({ xp: 28, repeat: false })
    expect((await syncIntroXp('u1', { deps: d })).result.xpGot).toBe(28)
  })
  it('два вызова подряд, не дожидаясь первого, — один запрос', async () => {
    writeIntro(played({}, 'u1'))
    const d = deps()
    await Promise.all([syncIntroXp('u1', { deps: d }), syncIntroXp('u1', { deps: d })])
    expect(d.claim).toHaveBeenCalledTimes(1)
  })
})

describe('экран: XP показан, только когда начислен', () => {
  it('строка итога игры: не начислено — строки нет; начислено — «+N»', () => {
    writeIntro(played())
    expect(renderToStaticMarkup(<IntroXpRow />)).toBe('')
    writeIntro(played({ xpGot: 28 }))
    expect(renderToStaticMarkup(<IntroXpRow />)).toContain('data-testid="race-summary-xp">+28<')
    writeIntro(played({ xpGot: 0 }))
    expect(renderToStaticMarkup(<IntroXpRow />)).toBe('')
  })
  it('рассказ Пита: метка «+N XP за первую игру» только с начисленным XP и только в рассказе-знакомстве', () => {
    const intro = { lines: ['раз'], cta: 'В ленту', audioUrl: null, voiced: 1 }
    expect(renderToStaticMarkup(<MemoryStory open intro={intro} introXp={28} />)).toContain('+28 XP за первую игру')
    expect(renderToStaticMarkup(<MemoryStory open intro={intro} introXp={null} />)).not.toContain('intro-story-xp')
    expect(renderToStaticMarkup(<MemoryStory open intro={intro} introXp={0} />)).not.toContain('intro-story-xp')
  })
  it('сторожа: итог игры ветвится только под plan.intro (обычная игра — прежняя строка XP); хук зовёт начисление и отдаёт начисленное вкладке', () => {
    const sum = read('../pitrace/RaceSummary.jsx'), hook = read('./useIntroFlow.js'), tab = read('../learn/LearnTab.jsx'), sql = read('../../../supabase/migrations/20261229120000_intro_xp.sql')
    expect(sum).toContain("{plan.intro ? <IntroXpRow /> : <div><dt>XP</dt><dd data-testid=\"race-summary-xp\">{r ? `+${r.xp}${r.capped ? ' (потолок дня)' : ''}` : '…'}</dd></div>}")
    expect(hook).toContain('syncIntroXp(userId)'); expect(hook).toContain('xp: grantedXp(state)')
    expect(tab).toContain('introXp={intro?.xp ?? null}')
    expect(sql).toContain(`v_cap constant integer := ${INTRO_XP_CAP};`) // потолок клиента и сервера — один
    expect(sql).toContain('if prof.intro_xp is not null then'); expect(sql).toContain('for update')
  })
})
