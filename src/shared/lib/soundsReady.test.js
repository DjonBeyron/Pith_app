import { describe, it, expect } from 'vitest'

// iPhone: после беззвучного прогрева элемент остаётся с duration = 0 — play() кончается мгновенно и без звука
const made = []
class FakeAudio {
  constructor(src) { this.src = src; this.currentTime = 0; this.duration = NaN; this.readyState = 0; this.paused = true; this.loads = 0; made.push(this) }
  play() { return Promise.resolve() }
  pause() {}
  load() { this.loads++; this.duration = NaN }
  addEventListener() {}
  removeEventListener() {}
}
globalThis.Audio = FakeAudio
const { playSound, whenSoundReady, onSoundPlayed, onSoundDropped } = await import('./sounds.js')
const { soundGate } = await import('./soundGate.js')
const tick = () => new Promise(r => setTimeout(r, 0))

describe('элементы звуков: прогрев не оставляет их пустыми', () => {
  it('«пустой» элемент (duration = 0) перезагружается перед запуском; в сообщении — путь и задержка', async () => {
    await whenSoundReady('typing-1')
    const el = made.at(-1)
    el.duration = 0
    const got = [], off = onSoundPlayed((name, d, info) => got.push([name, info.путь, typeof info.задержка]))
    playSound('typing-1'); await tick()
    expect(el.loads).toBe(1)
    expect(got).toEqual([['typing-1', 'audio', 'number']])
    off()
  })
  it('загруженный элемент не греется повторно', async () => {
    const el = made.at(-1)
    el.readyState = 4; el.duration = 1.15
    let plays = 0
    el.play = () => { plays++; return Promise.resolve() }
    await whenSoundReady('typing-1')
    expect(plays).toBe(0)
  })
  it('заглушённый воротами звук сообщает о себе', async () => {
    let t = 0
    const gate = soundGate(250, () => t)
    const got = [], off = onSoundDropped((name, info) => got.push([name, info.путь]))
    playSound('typing-1', 'тест', { gate }); t = 1000; await tick()
    expect(got).toEqual([['typing-1', 'audio']])
    off()
  })
})
