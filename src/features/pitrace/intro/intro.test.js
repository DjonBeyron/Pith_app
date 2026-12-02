import { describe, it, expect } from 'vitest'
import { INTRO_WORDS, INTRO_STEPS, INTRO_TOPICS, introWordsAt } from './introWords.js'
import { startStair, stairWord, stairPills, stairAnswer, stairCeil, STAIR_TRIALS, STAIR_START, PILLS } from './introStair.js'
import { introSignal, introMetrics, STEP_LEVEL, EAR_SHARE, INTRO_WEIGHT } from './introResult.js'
import { introOffer, RETRY_MS } from './introOffer.js'
import { applySignal, emptyLevel } from '../../../shared/lib/level/levelModel.js'
import { CONFIDENT_SIGMA } from '../../../shared/lib/level/levelRules.js'

const play = (pass, results, seed = 's1') => results.reduce((s, r) => stairAnswer(s, r, r === 'ok' ? 1500 : null), startStair(pass, seed))

describe('список слов «Знакомства»', () => {
  it('по три слова на ступень в каждом проходе, без повторов слов и переводов', () => {
    for (const pass of ['a', 'b']) for (let step = 1; step <= INTRO_STEPS; step++) expect(introWordsAt(pass, step)).toHaveLength(3)
    expect(new Set(INTRO_WORDS.map(w => w.en)).size).toBe(INTRO_WORDS.length)
    expect(new Set(INTRO_WORDS.map(w => w.ru)).size).toBe(INTRO_WORDS.length)
  })
  it('темы — из шести, каждая встречается; переводы одним словом', () => {
    expect(INTRO_WORDS.every(w => INTRO_TOPICS.includes(w.topic))).toBe(true)
    expect(new Set(INTRO_WORDS.map(w => w.topic)).size).toBe(INTRO_TOPICS.length)
    expect(INTRO_WORDS.every(w => !/\s/.test(w.ru) && !/\s/.test(w.en))).toBe(true)
  })
})

describe('адаптивная лесенка', () => {
  it('старт со ступени 2; верно — вверх, иначе — вниз; в проходе четыре слова', () => {
    let s = startStair('a')
    expect(stairWord(s).step).toBe(STAIR_START)
    s = stairAnswer(s, 'ok'); expect(stairWord(s).step).toBe(3)
    s = stairAnswer(s, 'ok'); expect(stairWord(s).step).toBe(4)
    s = stairAnswer(s, 'unknown'); expect(stairWord(s).step).toBe(3)
    s = stairAnswer(s, 'ok')
    expect(s).toMatchObject({ done: true, stop: 'full' })
    expect(s.trials).toHaveLength(STAIR_TRIALS)
    expect(stairWord(s)).toBeNull()
    expect(stairCeil(s)).toBe(3)
  })
  it('три промаха подряд — проход кончается раньше', () => {
    const s = play('b', ['wrong', 'unknown', 'late'])
    expect(s).toMatchObject({ done: true, stop: 'misses' })
    expect(s.trials.map(t => t.step)).toEqual([2, 1, 1])
    expect(stairCeil(s)).toBe(0)
  })
  it('слова в проходе не повторяются даже на краю лесенки; верх не выше 4', () => {
    const s = play('a', ['ok', 'ok', 'ok', 'ok'])
    expect(s.trials.map(t => t.step)).toEqual([2, 3, 4, 4])
    expect(new Set(s.trials.map(t => t.en)).size).toBe(4)
  })
  it('четыре пилюли, одна верная; проход A — английские слова, B — переводы; одно семя — одна игра', () => {
    const a = startStair('a', 'k'), pa = stairPills(a)
    expect(pa).toHaveLength(PILLS)
    expect(pa.filter(p => p.right)).toHaveLength(1)
    expect(pa.find(p => p.right).text).toBe(stairWord(a).en)
    expect(pa.every(p => /^[a-z]+$/.test(p.text))).toBe(true)
    const b = startStair('b', 'k'), pb = stairPills(b)
    expect(pb.find(p => p.right).text).toBe(stairWord(b).ru)
    expect(pb.every(p => /[а-я]/.test(p.text))).toBe(true)
    expect(stairPills(startStair('a', 'k'))).toEqual(pa)
  })
  it('неизвестный исход и ответ после конца ничего не меняют', () => {
    const s = startStair('a')
    expect(stairAnswer(s, 'bogus')).toBe(s)
    const done = play('a', ['ok', 'ok', 'ok', 'ok'])
    expect(stairAnswer(done, 'ok')).toBe(done)
  })
})

describe('итог игры → уровень и метрики', () => {
  it('проход A — словарь, проход B — слух (слабее); тап весит меньше голоса, «не знаю» — полный вес', () => {
    const a = play('a', ['ok', 'unknown']), b = play('b', ['ok', 'wrong'])
    const tap = introSignal({ a, b, tap: true }).obs, voice = introSignal({ a, b, tap: false }).obs
    expect(tap.map(o => o.axis)).toEqual(['vocab', 'vocab', 'ear', 'ear'])
    expect(tap[0]).toEqual({ axis: 'vocab', at: STEP_LEVEL[2], ok: true, weight: INTRO_WEIGHT.okTap })
    expect(voice[0].weight).toBe(1)
    expect(tap[1]).toMatchObject({ ok: false, weight: 1 })
    expect(tap[2].weight).toBeCloseTo(INTRO_WEIGHT.okTap * EAR_SHARE)
  })
  it('сильный игрок поднимает уровень, слабый опускает; уверенность растёт; брошенная игра двигает слабее', () => {
    const base = emptyLevel()
    const strong = applySignal(base, introSignal({ a: play('a', ['ok', 'ok', 'ok', 'ok']), b: play('b', ['ok', 'ok', 'ok', 'ok']), tap: false }), 1)
    const weak = applySignal(base, introSignal({ a: play('a', ['unknown', 'unknown', 'unknown']), b: play('b', ['wrong', 'late', 'unknown']), tap: true }), 1)
    expect(strong.vocab.level).toBeGreaterThan(base.vocab.level)
    expect(strong.ear.level).toBeGreaterThan(base.ear.level)
    expect(weak.vocab.level).toBeLessThan(base.vocab.level)
    expect(weak.ear.level).toBeLessThan(base.ear.level)
    expect(strong.vocab.sigma).toBeLessThan(base.vocab.sigma)
    const part = applySignal(base, introSignal({ a: play('a', ['ok']), tap: false }), 1)
    expect(part.vocab.sigma).toBeGreaterThan(strong.vocab.sigma)
    expect(part.ear).toEqual(base.ear) // до прохода B не дошёл — слух не тронут
  })
  it('метрики: исходы, доля «не знаю», потолки, темы, режим, незаконченная игра', () => {
    const a = play('a', ['ok', 'ok', 'unknown', 'ok']), b = play('b', ['ok'])
    const m = introMetrics({ a, b, tap: true, topic: 'travel' })
    expect(m).toMatchObject({ words: 5, ok: 4, unknown: 1, wrong: 0, late: 0, unknownShare: 0.2, avgOkMs: 1500, mode: 'tap', topic: 'travel', partial: true, stopA: 'full', stopB: null })
    expect(m.vocab).toEqual({ step: 3, cefr: 'B1' })
    expect(m.ear).toEqual({ step: 2, cefr: 'A2' })
    expect(Object.values(m.topics).reduce((n, t) => n + t.n, 0)).toBe(5)
    expect(introMetrics({ a: play('a', ['ok', 'ok', 'ok', 'ok']), b: play('b', ['ok', 'ok', 'ok', 'ok']) }).partial).toBe(false)
  })
})

describe('когда предлагать игру', () => {
  const unsure = emptyLevel(), sure = { ear: { level: 0.5, sigma: CONFIDENT_SIGMA }, vocab: { level: 0.5, sigma: CONFIDENT_SIGMA } }
  it('повод — сигнал трудности; спокойному зрителю — после четырёх досмотров', () => {
    for (const trigger of ['too_fast', 'too_easy', 'quick_skips']) expect(introOffer({ trigger, level: unsure })).toEqual({ ok: true, reason: null })
    expect(introOffer({ trigger: 'calm', level: unsure, watched: 3 })).toEqual({ ok: false, reason: 'not_yet' })
    expect(introOffer({ trigger: 'calm', level: unsure, watched: 4 }).ok).toBe(true)
    expect(introOffer({ level: unsure }).reason).toBe('not_yet')
  })
  it('не предлагаем: пройдена, контрольная группа, уровень известен, три отказа, недавно предлагали', () => {
    expect(introOffer({ trigger: 'too_fast', level: unsure, done: true }).reason).toBe('done')
    expect(introOffer({ trigger: 'too_fast', level: unsure, control: true }).reason).toBe('control')
    expect(introOffer({ trigger: 'too_fast', level: sure }).reason).toBe('confident')
    expect(introOffer({ trigger: 'too_fast', level: unsure, declines: 3 }).reason).toBe('declined')
    expect(introOffer({ trigger: 'too_fast', level: unsure, lastOfferAt: 1000, now: 1000 + RETRY_MS - 1 }).reason).toBe('recent')
    expect(introOffer({ trigger: 'too_fast', level: unsure, lastOfferAt: 1000, now: 1000 + RETRY_MS }).ok).toBe(true)
  })
})
