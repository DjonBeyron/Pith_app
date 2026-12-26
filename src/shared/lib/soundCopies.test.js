import { describe, it, expect } from 'vitest'

const made = []
class FakeAudio {
  constructor(src) { this.src = src; this.currentTime = 0; this.duration = 1; this.readyState = 4; this.paused = true; this.volume = 1; made.push(this) }
  play() { this.played = true; return Promise.resolve() }
  pause() {}
  load() {}
  addEventListener() {}
  removeEventListener() {}
}
globalThis.Audio = FakeAudio
const rendered = []
class FakeOffline {
  constructor(ch, length, rate) { this.length = length; this.sampleRate = rate; this.destination = {} }
  decodeAudioData() { const d = new Float32Array(4410).fill(0.01); return Promise.resolve({ numberOfChannels: 1, sampleRate: 44100, duration: 0.1, getChannelData: () => d }) }
  createBufferSource() { return { connect() {}, start() {} } }
  createGain() { const g = { gain: { value: 1 }, connect() {} }; rendered.push(g); return g }
  startRendering() { return Promise.resolve({ getChannelData: () => new Float32Array(this.length) }) }
}
Object.defineProperty(globalThis, 'navigator', { value: { audioSession: { type: 'auto' }, userAgent: 'iPhone' }, configurable: true })
const { prepare, gainOf, element } = await import('./soundCopies.js')
const { playSound, preloadSounds, onSoundPlayed, setSoundVolumes } = await import('./sounds.js')
const tick = () => new Promise(r => setTimeout(r, 0))
let n = 0
const deps = { Offline: FakeOffline, load: async () => new ArrayBuffer(8), makeUrl: b => `blob:${b.type}:${++n}` }

describe('копии звуков для <audio> без AudioContext', () => {
  it('усиленный звук — WAV с запечённым усилением, обычный — сам файл в памяти; играет копия, в журнале ×N', async () => {
    setSoundVolumes({ 'typing-1': 3 })
    await prepare([['typing-1', '/sounds/typing-1.mp3'], ['message-in', '/sounds/message-in.mp3']], deps)
    expect(rendered.some(g => g.gain.value === 3)).toBe(true)
    expect([gainOf('typing-1'), gainOf('message-in')]).toEqual([3, 1])
    preloadSounds({ context: false })
    expect(element('typing-1').src).toContain('audio/wav')
    expect(element('message-in').src).toContain('audio/mpeg')
    const got = [], off = onSoundPlayed((name, d, info) => got.push([name, info.путь, info.копия]))
    playSound('typing-1'); await tick()
    expect(element('typing-1').played).toBe(true)
    expect(element('typing-1').volume).toBe(1)
    expect(got).toEqual([['typing-1', 'audio', 3]])
    off()
  })
})
