import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { LEAVE_MIN, leaveShare, playedOnly, examPlayed, resumeFields, onRaceLeave, emitRaceLeave } from './raceLeave.js'
import { initRace } from './raceState.js'
import { scoreRace } from './raceSim.js'
import { outcomesOf } from './raceMemory.js'
import { normalizePlan } from '../rehearsal/rehearsalPlan.js'

const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const W = n => Array.from({ length: n }, (_, i) => ({ text: `w${i}`, translation: `п${i}` }))
// стадии как у прод-игры: A (6) → Допрос → B (6) → Допрос → «Скажи» (4 хода) → экзамен (2 + 1) → бонус → итог
const STAGES = [
  { type: 'announce', act: 'sprint', sid: 'sprint-ann' },
  { type: 'student', act: 'sprint', sid: 'sprint', words: W(6) },
  { type: 'student', act: 'sprint', sid: 'sprint3', words: W(6), mia: 'round' },
  { type: 'announce', act: 'catch', sid: 'catch-ann' },
  { type: 'student', act: 'catch', sid: 'catch', words: W(6) },
  { type: 'student', act: 'catch', sid: 'catch3', words: W(6), mia: 'round' },
  { type: 'student', act: 'phrases', sid: 'phrases2', turns: [1, 2, 3, 4] },
  { type: 'student', act: 'boss', sid: 'boss', mia: 'exam', offset: 0, words: [{ text: 'cat' }, { text: 'dog' }] },
  { type: 'student', act: 'boss', sid: 'boss2', mia: 'exam', offset: 2, words: [{ text: 'fox' }] },
  { type: 'student', act: 'boss', sid: 'boss-fast', mia: 'exam', bonus: true, words: W(3) },
  { type: 'summary', act: 'summary', sid: 'summary' },
].map((s, idx) => ({ ...s, idx, race: true }))
const at = sid => STAGES.find(s => s.sid === sid)
const hit = { hit: true, miss: false, ms: 900 }
const res = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, hit]))

describe('доля пройденного при выходе из игры', () => {
  it('шаги основного пути: 6 + 6 + 4 + 3 = 19; «Допрос» и бонус-круг не считаются', () => {
    const race = initRace()
    expect(leaveShare(STAGES, at('sprint-ann'), race)).toBe(0)
    expect(leaveShare(STAGES, at('sprint3'), race)).toBeCloseTo(6 / 19) // проход A пройден, идёт «Допрос»
    expect(leaveShare(STAGES, at('phrases2'), race)).toBeCloseTo(12 / 19)
    expect(leaveShare(STAGES, at('phrases2'), { ...race, phrases: [{ ok: true }, { ok: false }] })).toBeCloseTo(14 / 19) // два хода «Скажи» сыграны
    expect(leaveShare(STAGES, at('phrases2'), { ...race, phrases: Array(9).fill({ ok: true }) })).toBeCloseTo(16 / 19) // не больше размера стадии
    expect(leaveShare(STAGES, at('boss-fast'), race)).toBe(1)
    expect(leaveShare(STAGES, at('summary'), race)).toBe(1)
  })
  it('внутри прохода считаются отыгранные пилюли; порог 30 %', () => {
    const race = { ...initRace(), sprint: { words: W(6).map(w => w.text), results: res(5) } }
    expect(leaveShare(STAGES, at('sprint'), race)).toBeCloseTo(5 / 19)
    expect(leaveShare(STAGES, at('sprint'), race)).toBeLessThan(LEAVE_MIN) // 26 % — не пишем
    const b = { ...race, sprint: { ...race.sprint, results: res(6) }, catch: { words: W(6).map(w => w.text), results: { 0: hit, 1: { hit: false, miss: true }, 2: {} } } }
    expect(leaveShare(STAGES, at('catch'), b)).toBeCloseTo(8 / 19) // пустой результат (пилюля ещё едет) — не шаг
    expect(leaveShare(STAGES, at('catch'), b)).toBeGreaterThanOrEqual(LEAVE_MIN)
  })
  it('экзамен: считаются слова, на которые ответили или которые ушли', () => {
    const m = { total: 2, won: { 0: true }, dug: {} }
    expect(leaveShare(STAGES, at('boss'), initRace(), m)).toBeCloseTo(17 / 19)
    expect(leaveShare(STAGES, at('boss2'), initRace(), { total: 3, won: { 0: true }, dug: { 1: true } })).toBeCloseTo(18 / 19)
  })
  it('нет стадий или текущей стадии — 0', () => {
    expect(leaveShare([], at('sprint'), initRace())).toBe(0)
    expect(leaveShare(STAGES, null, initRace())).toBe(0)
  })
})

describe('запись при выходе — только отыгранное', () => {
  const plan = { game: 'race', chunks: ['a b'], words: [], extraWords: [], phrases: [], seed: 's' }
  it('невыехавшие пилюли прохода B не считаются промахом', () => {
    const texts = ['cat', 'dog', 'fox']
    const race = { ...initRace(), sprint: { words: texts, caps: {}, traps: [false, false, false], results: res(3), claims: 3, r2: null }, catch: { words: ['fox', 'cat', 'dog'], caps: {}, traps: [false, false, false], results: { 0: hit }, claims: 1, r2: null } }
    const raw = outcomesOf(scoreRace(plan, race))
    expect(raw.dog.outcome).toBe('hard') // так считает итог: «не успел» в проходе B — потому при выходе состояние сначала чистится
    const out = outcomesOf(scoreRace(plan, playedOnly(race)))
    expect(out.cat.outcome).toBe('good')
    expect(out.dog.outcome).toBe('good')
    expect(out.fox.outcome).toBe('good')
    expect(playedOnly(race).catch.words).toEqual(['fox'])
  })
  it('всё отыграно — состояние прежнее; пустое состояние не падает', () => {
    const race = { ...initRace(), sprint: { words: ['cat'], traps: [false], results: res(1), claims: 1, r2: null } }
    expect(playedOnly(race).sprint.words).toEqual(['cat'])
    expect(playedOnly(initRace()).catch.words).toEqual([])
    expect(playedOnly(null)).toBe(null)
  })
  it('экзамен: неназванные впереди слова в память не идут (не again)', () => {
    const stages = STAGES.filter(s => s.act === 'boss')
    const m = { total: 3, won: { 0: true }, zones: { 0: 'slow' }, dug: { 1: true }, failed: { 1: true } }
    expect(examPlayed(m, stages)).toEqual({ cat: { word: 'cat', outcome: 'hard', exam: true, zone: 'slow' }, dog: { word: 'dog', outcome: 'again', exam: true, zone: null } })
    expect(examPlayed({ total: 0 }, stages)).toEqual({})
  })
})

describe('поля плана «Продолжить игру» и сигнал', () => {
  it('нет resume — ничего (startAt из чужого JSON не проходит); есть — чистится', () => {
    expect(resumeFields({ startAt: 'boss-intro-ann' })).toEqual({})
    expect(resumeFields({ resume: { sent: { cat: 'good', dog: 'бред', '': 'hard' } }, startAt: 'phrases-ann' })).toEqual({ resume: { sent: { cat: 'good' } }, startAt: 'phrases-ann', startLabel: 'продолжение игры' })
    expect(resumeFields({ resume: {} })).toEqual({ resume: { sent: {} } })
  })
  it('normalizePlan пропускает их только у гонки и не ставит debugStart (память пишется)', () => {
    const base = { phrase: 'Nice | to meet you', words: [{ text: 'meet', translation: 'встретить' }], seed: 's1' }
    const p = normalizePlan({ ...base, game: 'race', resume: { sent: { meet: 'hard' } }, startAt: 'phrases-ann' })
    expect(p.resume).toEqual({ sent: { meet: 'hard' } })
    expect(p.startAt).toBe('phrases-ann')
    expect(p.debugStart).toBeUndefined()
    expect(normalizePlan({ ...base, game: 'race' }).resume).toBeUndefined()
    expect(normalizePlan({ ...base, resume: { sent: {} }, startAt: 'x' }).startAt).toBeUndefined()
  })
  it('сигнал доходит до слушателей; сбой слушателя не ломает выход', () => {
    const a = vi.fn(), off = onRaceLeave(a), offBad = onRaceLeave(() => { throw new Error('x') })
    emitRaceLeave({ stage: 'words' })
    expect(a).toHaveBeenCalledWith({ stage: 'words' })
    off(); offBad()
    emitRaceLeave({ stage: 'boss' })
    expect(a).toHaveBeenCalledTimes(1)
  })
})

describe('проводка записи при выходе (сторож по исходнику)', () => {
  const src = read('./useRaceMemoryWrite.js')
  it('выход пишет недоигранный этап только от порога, после итога — нет, и шлёт сигнал после записи', () => {
    expect(src).toContain("if (!lv || !st?.stage || st.stage === 'final' || !memoryOn(lv.plan)) return")
    expect(src).toContain('if (share < LEAVE_MIN)')
    expect(src).toContain('lv.write(st.stage, scoreRace(lv.plan, playedOnly(lv.box.s)), true).then(() => emitRaceLeave(')
    expect(src).toContain('(leave ? examPlayed : examOutcomes)(ex.m, ex.stages)')
  })
  it('продолжение: записанные до выхода слова ложатся в sent — повторно не пишутся; без сети этап уходит в очередь', () => {
    expect(src).toContain('sent: { ...plan.resume?.sent }')
    expect(src).toContain('queue: queueGameStage')
  })
  it('своего requestAnimationFrame и таймеров запись не заводит (правило игры)', () => {
    expect(src + read('./raceLeave.js')).not.toMatch(/requestAnimationFrame|setTimeout|setInterval/)
  })
})
