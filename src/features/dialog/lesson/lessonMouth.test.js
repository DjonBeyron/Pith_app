import { describe, it, expect } from 'vitest'
import { createLessonVoice } from './lessonVoice.js'
import { lessonKey } from './lessonScript.js'
import { forMouth } from './lessonSayAs.js'
import { buildCodeTrack } from '../../scene/v2/mouthVisemes.js'

const tick = () => new Promise(r => setTimeout(r, 0))

describe('рот Пита в репетиции', () => {
  it('рот по буквам: «о» — код E, «с» — зубы B, «л» — язык H; между словами кода нет', async () => {
    let tickFn = null
    const mouth = []
    const el = { currentTime: 0, pause() {}, play: () => Promise.resolve(), addEventListener() {}, removeEventListener() {} }
    const voice = { [lessonKey('no cat')]: { url: 'u', duration: 2.2, words: [{ word: 'но', start: 0, end: 1 }, { word: 'если', start: 1.2, end: 2 }] } }
    const v = createLessonVoice({ voice, getEl: () => el, sound: { wait: async () => {}, prepare: () => 'audio' }, envOf: () => null, onMouth: (lv, code) => mouth.push([lv > 0, code]), now: () => 0, setTick: fn => { tickFn = fn; return 1 }, clearTick() {} })
    v.say('no cat'); await tick(); await tick(); await tick()
    el.currentTime = 0.7; tickFn()
    expect(mouth.at(-1)).toEqual([true, 'E'])
    el.currentTime = 1.1; tickFn()
    expect(mouth.at(-1)[1]).toBeNull()
    const seen = new Set()
    for (let t = 1.2; t < 2; t += 0.02) { el.currentTime = t; tickFn(); seen.add(mouth.at(-1)[1]) }
    expect([...seen]).toEqual(expect.arrayContaining(['C', 'B', 'H']))
    v.stop()
  })
})

describe('рот Пита в репетиции — упреждение и итог рта', () => {
  it('по огибающей рот открывается раньше звука на упреждение, закрывается не раньше его конца; в конце реплики — строка «рот: …»', async () => {
    let tickFn = null, wall = 0
    const mouth = [], diag = []
    const el = { currentTime: 0, playbackRate: 1, pause() {}, play: () => Promise.resolve(), addEventListener() {}, removeEventListener() {} }
    const env = { hz: 40, levels: Float32Array.from({ length: 80 }, (_, i) => (i >= 20 && i < 40 ? 1 : 0)) } // звук с 0,5 до 1,0 с
    const v = createLessonVoice({ voice: { [lessonKey('hi')]: { url: 'u', duration: 2 } }, getEl: () => el, sound: { wait: async () => {}, prepare: () => 'audio' }, envOf: () => env, onMouth: lv => mouth.push({ open: lv > 0.12, t: el.currentTime }), onDiag: l => diag.push(l), now: () => wall, setTick: fn => { tickFn = fn; return 1 }, clearTick() {} })
    v.say('hi'); await tick(); await tick(); await tick()
    for (let ms = 40; ms <= 1400; ms += 40) { wall = ms; el.currentTime = ms / 1000; tickFn() }
    const opened = mouth.find(m => m.open).t, closed = mouth.find(m => !m.open && m.t > 0.6).t
    expect(opened).toBeLessThan(0.5); expect(opened).toBeGreaterThanOrEqual(0.4)
    expect(closed).toBeGreaterThanOrEqual(0.96); expect(closed).toBeLessThanOrEqual(1.04)
    v.stop()
    expect(diag).toHaveLength(1)
    expect(diag[0]).toMatch(/^рот: часы <audio>\.currentTime, опрос таймер 40 мс; шаг часов мин\/ср\/макс 40\/40\/40 мс/)
    expect(diag[0]).toMatch(/рот к огибающей: лаг -\d+ мс/)
  })
})

describe('английские слова — рот по звучанию', () => {
  const codes = word => buildCodeTrack(forMouth([{ word, start: 0, end: 1 }])).map(s => s.code)
  it('«Hi», «Mikafe», «bye» — широкое «а»; «to» — трубочка; «please» — зубы на «и»', () => {
    for (const w of ['Hi!', 'Mikafe.', 'bye', 'one']) expect(codes(w), w).toContain('D')
    expect(codes('to')).toContain('F')
    expect(codes('please')).not.toContain('C')
  })
  it('русские и прочие слова не меняются', () => {
    const words = [{ word: 'так', start: 0, end: 1 }, { word: 'pizza', start: 1, end: 2 }]
    expect(forMouth(words)).toEqual(words)
  })
})
