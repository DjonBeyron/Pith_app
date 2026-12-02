import { describe, it, expect } from 'vitest'
import { buildGamePlan } from './racePlanGame.js'
import { planReadiness, playableWords, ruKey, READY_MIN } from './racePlanReady.js'
import { pickBasePhrase, basePlanOf } from './racePlanBase.js'
import { transKey } from '../raceTrans.js'
import { sprintWords, extrasOf, SPRINT_MAX } from '../raceWords.js'
import { standbyWords, STANDBY_WORDS } from '../raceStandby.js'
import { buildRaceActs } from '../raceRecipe.js'
import { memoryOn } from '../raceMemory.js'
import { starterWords, starterPhrases } from '../intro/introSet.js'
import { FIXTURE_IDS, fixtureSource } from '../../rehearsal/rehearsalFixtures.js'
import { CURRICULA, row, deps } from './racePlanTestData.js'

const ALL = ['nice', 'meet', 'you', 'where', 'from', 'how', 'old', 'good', 'morning', 'thank', 'see', 'later']
const lib = (words = ALL) => new Map(words.flatMap(w => [[w, { url: `u/${w}` }], [ruKey(`пер-${w}`), { url: `u/ru-${w}` }]]))
const D = (memory, over = {}) => deps({ memory, wordAudio: lib(), today: '2026-12-02', errors: [], ...over })
const due = (w, step = 1, extra = {}) => row(w, step, { due_on: '2026-12-01', ...extra })
const later = (w, step = 2, extra = {}) => row(w, step, { due_on: '2026-12-20', ...extra })
const eight = [due('nice'), due('meet'), later('where'), later('from'), later('how'), later('old'), later('good'), later('morning')]
const foreign = new Set([...STANDBY_WORDS.map(w => w.text), ...FIXTURE_IDS.flatMap(id => (fixtureSource(id).words ?? []).map(w => w.text))])

describe('planReadiness: пороги и причины отказа', () => {
  it('ключ озвучки перевода совпадает с raceTrans.transKey', () => {
    for (const t of ['Привет', ' пер-nice ', 'ёж!', '']) expect(ruKey(t)).toBe(transKey(t))
  })
  it('отпуск, нет данных, пустая память', () => {
    expect(planReadiness(D(eight), { vacation: true })).toMatchObject({ ok: false, reason: 'vacation' })
    expect(planReadiness(D(eight, { wordAudio: null }))).toMatchObject({ ok: false, reason: 'offline' })
    expect(planReadiness(D(eight, { errors: ['memory: сеть'] }))).toMatchObject({ ok: false, reason: 'offline' })
    expect(planReadiness(D(eight, { errors: ['ruMap: сеть'] })).ok).toBe(true) // смыслы фраз — не помеха
    expect(planReadiness(D([]))).toMatchObject({ ok: false, reason: 'empty', need: READY_MIN })
  })
  it('мало слов — сколько ещё нужно; служебные и без перевода не считаются', () => {
    const r = planReadiness(D([due('nice'), due('meet'), due('you'), row('to', 1), row('zzz', 1)]))
    expect(r).toMatchObject({ ok: false, reason: 'few', need: 3, have: 3, due: 3 })
  })
  it('слова без озвучки (слова или перевода) не годятся', () => {
    const r = planReadiness(D(eight, { wordAudio: lib(['nice', 'meet', 'where']) }))
    expect(r).toMatchObject({ ok: false, reason: 'few', need: 3, have: 3, unvoiced: 5 })
    expect(playableWords(D(eight, { wordAudio: lib(['nice']) })).words.map(w => w.text)).toEqual(['nice'])
  })
  it('хватает слов — можно', () => {
    expect(planReadiness(D(eight))).toEqual({ ok: true, reason: null, need: 0, have: 8, due: 2, unvoiced: 0 })
  })
})

describe('pickBasePhrase: опорная фраза', () => {
  it('больше всего слов «пора повторить»', () => {
    expect(pickBasePhrase(D([due('where'), due('from'), due('nice'), later('meet')])).id).toBe('m2')
  })
  it('поровну — со слабой ступенью', () => {
    expect(pickBasePhrase(D([due('nice', 3), due('meet', 3), due('how', 1), due('old', 1)])).id).toBe('m3')
  })
  it('ничего не просрочено — модуль, чьё слово повторяли последним', () => {
    const mem = [later('nice', 2, { last_reviewed_at: '2026-11-01T10:00:00Z' }), later('morning', 2, { last_reviewed_at: '2026-11-20T10:00:00Z' })]
    expect(pickBasePhrase(D(mem)).id).toBe('m4')
  })
  it('своих модулей нет — null; начатый модуль без слов в памяти — свой', () => {
    expect(pickBasePhrase(D([]))).toBeNull()
    expect(pickBasePhrase(D([], { startedIds: ['m6'] })).id).toBe('m6')
    expect(pickBasePhrase(D([row('good', 1)], { curricula: CURRICULA.filter(m => m.id === 'm7') }))).toBeNull() // черновик не в счёт
  })
  it('basePlanOf: слова модуля из памяти, «пора» первыми, потом до двух временных', () => {
    const d = D([later('nice'), due('meet')])
    expect(basePlanOf(CURRICULA[0], d)).toEqual({ phrase: 'Nice to meet you', chunks: ['Nice to meet you'], translation: 'скажи, что рад знакомству', moduleId: 'm1',
      words: [{ text: 'meet', translation: 'пер-meet', level: 1, due: true, lapses: 0 }, { text: 'nice', translation: 'пер-nice', level: 1, due: false, lapses: 0 },
        { text: 'you', translation: 'пер-you', level: 0, due: false, lapses: 0 }] }) // «временное» слово: урок не пройден — серое, в память не пишется
  })
})

describe('buildGamePlan: прод-план без чужих слов', () => {
  it('отказ с причиной: пусто, мало, отпуск', () => {
    expect(buildGamePlan(D([]))).toMatchObject({ ok: false, reason: 'empty', plan: null })
    expect(buildGamePlan(D([due('nice')]))).toMatchObject({ ok: false, reason: 'few', need: 5, plan: null })
    expect(buildGamePlan(D(eight), { vacation: true })).toMatchObject({ ok: false, reason: 'vacation', plan: null })
  })
  it('всё из памяти: режим этапов, память пишется, чужих слов нет', () => {
    const { ok, plan } = buildGamePlan(D(eight))
    expect(ok).toBe(true)
    expect(plan).toMatchObject({ game: 'race', source: 'memory', round: 'stages', starter: true, moduleId: 'm1' })
    expect(memoryOn(plan)).toBe(true)
    const flying = sprintWords(plan).map(w => w.text)
    expect(flying).toHaveLength(6)
    expect(flying.slice(0, 3).sort()).toEqual(['meet', 'nice', 'you']) // слова опорной фразы первыми; you — временное (урок не пройден)
    expect(sprintWords(plan).find(w => w.text === 'you').level).toBe(0)
    for (const w of flying) expect(w === 'you' || eight.some(r => r.word === w)).toBe(true)
    expect(plan.phrases.filter(p => p.own).map(p => p.id)).toEqual(['m4']) // «Скажи»: только доученные фразы — «Nice to meet you» без you не идёт
    expect(buildRaceActs(plan, false, false).acts.map(a => a.id)).toEqual(['sprint', 'catch', 'phrases', 'summary']) // без «Вершины» и «Спуска»; экзамена нет — усвоенных слов «пора» меньше трёх
    expect(buildRaceActs(plan, true, false).acts.map(a => a.id)).toEqual(['sprint', 'catch', 'summary'])
  })
  it('слов «пора» много — игра берёт до десяти, просроченные вперёд', () => {
    const mem = ALL.filter(w => w !== 'you').map(w => due(w))
    const flying = sprintWords(buildGamePlan(D(mem)).plan)
    expect(flying).toHaveLength(SPRINT_MAX)
    expect(flying.filter(w => w.level > 0).every(w => w.due)).toBe(true)
    expect(flying.filter(w => w.level === 0).length).toBeLessThanOrEqual(2)
  })
  it('добор — только стартовый набор: ни дежурных слов, ни фикстур, ни чужих модулей', () => {
    const { plan } = buildGamePlan(D([due('how')]), { test: true })
    const starter = new Set(starterWords().map(w => w.text))
    const mine = new Set(['how', 'old', 'you']) // how — из памяти, old и you — временные слова опорной фразы
    for (const w of [...sprintWords(plan), ...extrasOf(plan), ...standbyWords([], plan)]) expect(mine.has(w.text) || starter.has(w.text)).toBe(true)
    expect(plan.phrases.filter(p => !p.own).every(p => starterPhrases().some(s => s.id === p.id))).toBe(true)
    expect(plan.phrases.some(p => p.id === 'm5')).toBe(false) // первые модули по дате больше не дежурные
    const bare = buildGamePlan(D([due('how')], { curricula: CURRICULA.filter(m => m.id === 'm3') }), { test: true }).plan
    for (const w of [...sprintWords(bare), ...standbyWords([], bare)]) expect(foreign.has(w.text) && !starter.has(w.text)).toBe(false)
  })
  it('режим теста админа: порог не мешает, память не пишется', () => {
    const { ok, plan } = buildGamePlan(D([due('nice'), due('meet')]), { test: true })
    expect(ok).toBe(true)
    expect(plan.memoryWrite).toBe(false)
    expect(memoryOn(plan)).toBe(false)
  })
  it('нет своих фраз — no_phrase; вторая игра дня — другое семя', () => {
    expect(buildGamePlan(D([]), { test: true })).toMatchObject({ ok: false, reason: 'no_phrase', plan: null })
    expect(buildGamePlan(D(eight), { run: 1 }).plan.seed).not.toBe(buildGamePlan(D(eight)).plan.seed)
  })
  it('слово без озвучки в игру не едет', () => {
    const { plan } = buildGamePlan(D(eight, { wordAudio: lib(ALL.filter(w => w !== 'morning')) }))
    expect([...sprintWords(plan), ...extrasOf(plan)].map(w => w.text)).not.toContain('morning')
  })
})
