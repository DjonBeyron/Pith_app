import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('../../shared/lib/intro/introState.js', () => ({ readIntro: () => ({ result: null }) }))
vi.mock('../../shared/lib/level/levelFeed.js', () => ({ getLevel: () => ({ ear: { level: 0.5, sigma: 0.35, n: 0 }, vocab: { level: 0.5, sigma: 0.35, n: 0 }, updatedAt: 0 }), subscribeLevel: () => () => {} }))
vi.mock('../../shared/api/difficultyApi.js', () => ({ MIN_DIFFICULTY_VOTES: 5 }))

const { fitLevel, introLevelAt } = await import('./feedLevelFit.js')
const { rankFeed } = await import('./feedKnowledge.js')
const { rankFeedByConfig } = await import('./feedRankEngine.js')
const { normalizeConfig, activeWeights } = await import('../../shared/lib/ranking/feedConfig.js')

// Уровень слушателя ставит фразы ленты у всех, у кого в профиле уровня есть данные (решение владельца 2026-12-29). Слабому — лёгкие
// первыми, сильному — посложнее; уровня нет — порядок прежний.
const lvl = (ear, n = 4) => ({ ear: { level: ear, sigma: 0.15, n }, vocab: { level: ear, sigma: 0.15, n }, updatedAt: 1 })
// Порядок админа начинается с трудных: сложность 3, 2, 1, 3, 2, 1…
const mods = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, difficultyAdmin: 3 - (i % 3), difficultyVotes: 0, lessonIds: [] }))
const ids = list => list.map(m => m.id)
const diffs = list => list.map(m => m.difficultyAdmin)
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('fitLevel — когда уровень идёт в порядок ленты (у всех, у кого он есть)', () => {
  it('есть хотя бы одно наблюдение по оси слуха — уровень идёт в порядок, знакомство для этого не нужно', () => { const l = lvl(0.2, 1); expect(fitLevel({ level: l })).toBe(l) })
  it('уровень пуст (новый человек, вышел из аккаунта) или не известен — null: порядок прежний', () => {
    expect(fitLevel({ level: lvl(0.5, 0) })).toBeNull()
    expect(fitLevel({ level: null })).toBeNull()
    expect(fitLevel({ level: { vocab: { level: 0.2, sigma: 0.1, n: 3 } } })).toBeNull()
    expect(fitLevel()).toBeNull() // настоящий источник в этом тесте — пустой уровень
  })
  it('introLevelAt — отметка «уровень игры-знакомства учтён»', () => {
    expect(introLevelAt({ result: { levelAt: 5 } })).toBe(5)
    expect(introLevelAt({ result: { signal: {} } })).toBe(0); expect(introLevelAt({ result: null })).toBe(0)
  })
})

describe('порядок ленты по уровню — прежний движок (legacy)', () => {
  it('без уровня и без памяти — порядок админа как есть (та же ссылка)', () => expect(rankFeed(mods, {})).toBe(mods))
  it('слабый: лёгкие первыми, потом средние, потом трудные; среди равных — порядок админа', () => {
    const out = rankFeed(mods, { level: lvl(0.15), seed: 1 })
    expect(diffs(out).slice(0, 3)).toEqual([1, 1, 1]); expect(out[0].id).toBe('m2')
  })
  it('сильный после игры до B1 (уровень 0,58): средние первыми; после игры до B2 (0,72): трудные первыми', () => {
    expect(diffs(rankFeed(mods, { level: lvl(0.58), seed: 1 })).slice(0, 3)).toEqual([2, 2, 2])
    const hard = rankFeed(mods, { level: lvl(0.72), seed: 1 })
    expect(diffs(hard).slice(0, 3)).toEqual([3, 3, 3]); expect(hard[0].id).toBe('m0')
  })
  it('слабый и сильный видят разную первую фразу', () => expect(rankFeed(mods, { level: lvl(0.15) })[0].id).not.toBe(rankFeed(mods, { level: lvl(0.58) })[0].id))
  it('ступени памяти главнее уровня: фраза с шатающимся словом идёт первой, уровень решает внутри ступени', () => {
    const list = [...mods.slice(0, 8), { id: 'mw', difficultyAdmin: 3, difficultyVotes: 0, lessonIds: ['s', 'l1', 'f'] }]
    const rank = { stepOf: new Map([['keep', 1]]), lessonWord: new Map([['l1', 'keep']]), seed: 1, level: lvl(0.15) }
    const out = rankFeed(list, rank)
    expect(out[0].id).toBe('mw'); expect(out[1].difficultyAdmin).toBe(1)
  })
  it('сложность не задана — считается «легко» (как и раньше)', () => {
    const list = [{ id: 'a', difficultyAdmin: 3, lessonIds: [] }, { id: 'b', lessonIds: [] }, { id: 'c', difficultyAdmin: 2, lessonIds: [] }]
    expect(ids(rankFeed(list, { level: lvl(0.15) }))).toEqual(['b', 'c', 'a'])
  })
  it('rankFeedByConfig: без fit — прежний порядок; с fit — по уровню, даже если память ещё не пришла', () => {
    expect(rankFeedByConfig(mods, null, null)).toBe(mods)
    expect(rankFeedByConfig(mods, null, null, lvl(0.15))[0].id).toBe('m2')
    expect(rankFeedByConfig(mods, { stepOf: new Map(), lessonWord: new Map(), seed: 1 }, null, lvl(0.58))[0].id).toBe('m1')
  })
})

describe('порядок ленты по уровню — взвешенный движок', () => {
  const cfg = normalizeConfig({ engine: 'weighted' })
  const rank = { stepOf: new Map([['zzz', 1]]), lessonWord: new Map(), seed: 1 }
  it('level_fit в админке ещё «собираем» и сам не включается; с fit лента считает его со своим весом', () => {
    expect(activeWeights(cfg).has('level_fit')).toBe(false)
    expect(activeWeights(cfg, ['level_fit']).has('level_fit')).toBe(true)
    expect(activeWeights(cfg, ['level_fit']).get('level_fit')).toBeCloseTo(15 / (60 + 20 + 8 + 6 + 3 + 15), 6)
  })
  it('сильному трудные фразы поднимаются, слабому — нет', () => {
    const pos = list => ids(list).indexOf('m0')
    const none = rankFeedByConfig(mods, rank, cfg), weak = rankFeedByConfig(mods, rank, cfg, lvl(0.1)), strong = rankFeedByConfig(mods, rank, cfg, lvl(0.75))
    expect(pos(strong)).toBeLessThan(pos(weak)); expect(pos(strong)).toBeLessThanOrEqual(pos(none))
    expect(ids(strong)).not.toEqual(ids(weak))
  })
})

describe('сторожа по исходникам', () => {
  it('лента берёт новый уровень, только пока скрыта (слайд под пальцем не пересоздаётся), и передаёт его в порядок', () => {
    const fit = read('./feedLevelFit.js'), mod = read('./useFeedModules.js')
    expect(fit).toContain('if (visible) return undefined')
    expect(fit).toContain('return subscribeLevel(take)')
    expect(mod).toContain('const { fit, introAt } = useFitLevel(visible)')
    expect(mod).toContain('rank, config, fit),')
    expect(mod).toContain('[modules, startedIds, rank, config, fit],')
  })
  it('на первую фразу нового порядка лента встаёт только по свежей отметке игры-знакомства, а не когда уровень появился или сменился', () => {
    const fit = read('./feedLevelFit.js'), mod = read('./useFeedModules.js')
    expect(mod).toContain('useFitJump(introAt, ranked, setPinnedId)')
    expect(fit).toContain('if (!was && introAt && Date.now() - introAt < JUMP_FRESH_MS && ranked[0]) jumpTo(ranked[0].id)')
    expect(fit).toContain('}, [introAt])')
    expect(fit).not.toMatch(/jumpTo\([^)]*\)[^\n]*\n[^\n]*\[fit\]/)
  })
  it('хук знакомства применяет уровень игры через introLevel (один раз), а не сам', () => {
    const hook = read('../intro/useIntroFlow.js')
    expect(hook).toContain('syncIntroLevel(userId)')
    expect(hook).not.toContain('applyLevelSignal')
  })
})
