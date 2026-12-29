import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../shared/api/introApi.js', () => ({ saveIntro: vi.fn(async s => s) }))
vi.mock('../../shared/lib/level/levelFeed.js', () => ({ applyLevelSignal: vi.fn(), levelSync: vi.fn() }))

import { levelPlan, syncIntroLevel, GUEST } from './introLevel.js'
import { readIntro, writeIntro, emptyIntro, markPlayed, markDone, mergeIntro, toProfile, fromProfile } from '../../shared/lib/intro/introState.js'
import { introSignal } from '../pitrace/intro/introResult.js'
import { applySignal, emptyLevel, pickTargetDifficulty } from '../../shared/lib/level/levelModel.js'

// Этап 5 знакомства: сигнал игры применяется к профилю уровня ОДИН раз. Отметка — в итоге игры (result.levelAt / levelFor), вместе
// с ним лежит на устройстве и в профиле. Здесь же — что за уровень даёт игра слабому и сильному (настоящие introSignal и applySignal).
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
const SIGNAL = { type: 'intro', obs: [{ axis: 'vocab', at: 0.4, ok: false, weight: 0.8 }, { axis: 'ear', at: 0.4, ok: false, weight: 0.56 }] }
const played = (extra = {}, owner = null) => ({ ...markPlayed(emptyIntro(), { mode: 'tap', signal: SIGNAL, mistakes: [], ...extra }, 1000), owner })
const deps = () => ({ apply: vi.fn(), sync: vi.fn(async () => 'carried'), save: vi.fn(async s => s) })

beforeEach(() => { vi.stubGlobal('localStorage', mem()) })

describe('levelPlan — что делать с уровнем', () => {
  it('игра не сыграна, итога или наблюдений нет — ничего', () => {
    expect(levelPlan(emptyIntro())).toBeNull()
    expect(levelPlan(markPlayed(emptyIntro(), { mode: 'tap' }, 1))).toBeNull()
    expect(levelPlan(markPlayed(emptyIntro(), { signal: { type: 'intro', obs: [] } }, 1))).toBeNull()
    expect(levelPlan({ ...played(), step: 'offered' })).toBeNull()
  })
  it('сыграно, отметки нет — применить (гостю и вошедшему; и на шаге «пройдено»)', () => {
    expect(levelPlan(played())).toBe('apply')
    expect(levelPlan(played({}, 'u1'), 'u1')).toBe('apply')
    expect(levelPlan(markDone(played(), 2000))).toBe('apply')
  })
  it('отметка есть и она того же человека — ничего (повторное открытие, рассказ с начала, второе устройство)', () => {
    expect(levelPlan(played({ levelAt: 5, levelFor: GUEST }))).toBeNull()
    expect(levelPlan(played({ levelAt: 5, levelFor: 'u1' }, 'u1'), 'u1')).toBeNull()
  })
  it('учтено гостем, теперь вошёл — проверить перенос', () => expect(levelPlan(played({ levelAt: 5, levelFor: GUEST }, 'u1'), 'u1')).toBe('claim'))
  it('итог другого аккаунта и итог аккаунта после выхода — не трогаем', () => {
    expect(levelPlan(played({}, 'u1'), 'u2')).toBeNull()
    expect(levelPlan(played({}, 'u1'), null)).toBeNull()
    expect(levelPlan(played({ levelAt: 5, levelFor: 'u1' }, 'u1'), null)).toBeNull()
  })
})

describe('syncIntroLevel — один раз', () => {
  it('гость: сигнал применён, отметка на устройстве; второй и третий вызов ничего не делают', async () => {
    writeIntro(played())
    const d = deps()
    const s = await syncIntroLevel(null, { now: 7000, deps: d })
    expect(d.apply).toHaveBeenCalledTimes(1); expect(d.apply).toHaveBeenCalledWith(SIGNAL)
    expect(s.result).toMatchObject({ levelAt: 7000, levelFor: GUEST })
    expect(readIntro().result.levelAt).toBe(7000)
    expect(await syncIntroLevel(null, { deps: d })).toBeNull(); expect(await syncIntroLevel(null, { deps: d })).toBeNull()
    expect(d.apply).toHaveBeenCalledTimes(1); expect(d.save).toHaveBeenCalledTimes(1)
  })
  it('отметка стоит ДО применения: слушатели уровня (лента) уже видят, что уровень от игры', async () => {
    writeIntro(played())
    const d = deps()
    d.apply.mockImplementation(() => { expect(readIntro().result.levelAt).toBe(9) })
    await syncIntroLevel(null, { now: 9, deps: d })
    expect(d.apply).toHaveBeenCalledTimes(1)
  })
  it('два вызова подряд, не дожидаясь первого (двойной эффект) — применено один раз', async () => {
    writeIntro(played())
    const d = deps()
    await Promise.all([syncIntroLevel(null, { deps: d }), syncIntroLevel(null, { deps: d })])
    expect(d.apply).toHaveBeenCalledTimes(1)
  })
  it('вошедший: отметка с его id уходит в профиль вместе с итогом', async () => {
    writeIntro(played({}, 'u1'))
    const d = deps()
    await syncIntroLevel('u1', { now: 3, deps: d })
    expect(toProfile(d.save.mock.calls[0][0]).result).toMatchObject({ levelAt: 3, levelFor: 'u1', signal: SIGNAL })
  })
  it('второе устройство: итог с отметкой пришёл из профиля — сигнал не применяется', async () => {
    const remote = fromProfile({ intro_played_at: '2026-12-28T10:00:00Z', intro_done_at: '2026-12-28T10:05:00Z', intro_result: { signal: SIGNAL, levelAt: 5, levelFor: 'u1' } })
    writeIntro(mergeIntro(emptyIntro(), remote, 'u1'))
    const d = deps()
    expect(await syncIntroLevel('u1', { deps: d })).toBeNull()
    expect(d.apply).not.toHaveBeenCalled()
  })
  it('гость вошёл, профиль уровня был пуст (уровень гостя перенесён) — сигнал НЕ применяется второй раз, отметка переписана на аккаунт', async () => {
    writeIntro(played({ levelAt: 5, levelFor: GUEST }, 'u1'))
    const d = deps()
    const s = await syncIntroLevel('u1', { deps: d })
    expect(d.sync).toHaveBeenCalledWith('u1'); expect(d.apply).not.toHaveBeenCalled()
    expect(s.result).toMatchObject({ levelAt: 5, levelFor: 'u1' })
    expect(await syncIntroLevel('u1', { deps: d })).toBeNull()
  })
  it('гость вошёл в аккаунт, где уровень уже был (уровень гостя отброшен) — итог игры применяется к уровню аккаунта, один раз', async () => {
    writeIntro(played({ levelAt: 5, levelFor: GUEST }, 'u1'))
    const d = deps(); d.sync.mockResolvedValue('fetched')
    await syncIntroLevel('u1', { deps: d })
    expect(d.apply).toHaveBeenCalledTimes(1)
    await syncIntroLevel('u1', { deps: d })
    expect(d.apply).toHaveBeenCalledTimes(1)
  })
  it('профиль уровня ещё не читали — ждём следующего раза, отметка гостя остаётся', async () => {
    writeIntro(played({ levelAt: 5, levelFor: GUEST }, 'u1'))
    const d = deps(); d.sync.mockResolvedValue(null)
    expect(await syncIntroLevel('u1', { deps: d })).toBeNull()
    expect(readIntro().result.levelFor).toBe(GUEST); expect(d.apply).not.toHaveBeenCalled()
  })
})

describe('какой уровень даёт игра (настоящие introSignal и applySignal; лесенка автоподбора: A1×4, A2×3, B1)', () => {
  const level = (steps, res, tap = true) => {
    const tr = steps.map((s, i) => ({ step: s, result: res(s, i) }))
    return applySignal(emptyLevel(), { type: 'intro', obs: [...introSignal({ a: { trials: tr }, tap }).obs, ...introSignal({ b: { trials: tr }, tap }).obs] }, 1)
  }
  const AUTO = [1, 1, 1, 1, 2, 2, 2, 3], WIDE = [1, 1, 2, 2, 3, 3, 4, 4]
  it('слабый (ошибки начиная с A2) — уровень низкий, лента целится в «легко»', () => {
    const l = level(AUTO, s => (s >= 2 ? 'wrong' : 'ok'))
    expect(l.ear.level).toBeLessThan(0.3); expect(l.vocab.level).toBeLessThan(0.3); expect(pickTargetDifficulty(l, 0)).toBe(1)
  })
  it('всё мимо — у самого дна', () => expect(level(AUTO, () => 'wrong').ear.level).toBeLessThan(0.1))
  it('сильный (всё верно) — выше середины, цель «средне»: лесенка автоподбора кончается на B1, выше она не измеряет', () => {
    const l = level(AUTO, () => 'ok')
    expect(l.ear.level).toBeGreaterThan(0.55); expect(l.vocab.level).toBeGreaterThan(0.55); expect(pickTargetDifficulty(l, 0)).toBe(2)
  })
  it('лесенка до B2 (настройка админа), всё верно — уровень высокий, цель «сложно»', () => {
    const l = level(WIDE, () => 'ok')
    expect(l.ear.level).toBeGreaterThan(0.65); expect(pickTargetDifficulty(l, 0)).toBe(3)
  })
  it('один промах на трудном слове не перечёркивает верные ответы попроще: уровень остаётся средним', () => {
    const l = level(AUTO, s => (s >= 3 ? 'wrong' : 'ok'))
    expect(l.ear.level).toBeGreaterThan(0.4); expect(pickTargetDifficulty(l, 0)).toBe(2)
  })
  it('лёгкие слова не «съедают» неопределённость: верный ответ на трудном слове двигает уровень, порядок наблюдений не важен', () => {
    const obs = introSignal({ a: { trials: AUTO.map(s => ({ step: s, result: 'ok' })) }, tap: false }).obs
    const a = applySignal(emptyLevel(), { type: 'intro', obs }, 1), b = applySignal(emptyLevel(), { type: 'intro', obs: [...obs].reverse() }, 1)
    expect(a.vocab.level).toBeCloseTo(b.vocab.level, 6); expect(a.vocab.level).toBeGreaterThan(0.58); expect(a.vocab.n).toBe(1)
  })
})
