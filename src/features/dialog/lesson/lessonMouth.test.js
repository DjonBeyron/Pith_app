import { describe, it, expect } from 'vitest'
import { createLessonVoice } from './lessonVoice.js'
import { lessonKey } from './lessonScript.js'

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
