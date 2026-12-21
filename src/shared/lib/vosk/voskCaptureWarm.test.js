import { describe, it, expect, beforeEach } from 'vitest'
import { warmKeptCapture, keptCapture, closeKeptCapture } from './voskCapture.js'
import { resetRegistry } from '../audioContextRegistry.js'

// Прогрев захвата к первому ходу финала-диалога: контекст создаётся заранее, слушает вхолостую до первого ненулевого звука и остаётся «оставленным»
class Ctx {
  constructor() { this.state = 'running'; this.sampleRate = 48000; this.destination = {}; Ctx.made += 1; Ctx.last = this }
  resume() { return Promise.resolve() }
  close() { this.state = 'closed'; return Promise.resolve() }
  createMediaStreamSource() { return { connect() {}, disconnect() { Ctx.off += 1 } } }
  createScriptProcessor() { const n = { connect() {}, disconnect() { Ctx.off += 1 }, onaudioprocess: null }; this.node = n; return n }
}
const chunk = v => ({ inputBuffer: { getChannelData: () => new Float32Array(64).fill(v) } })

describe('warmKeptCapture', () => {
  beforeEach(() => { closeKeptCapture('тест', () => {}); resetRegistry(); Ctx.made = 0; Ctx.off = 0 })
  it('тишина не считается; первый звук → onFlow(мс), узлы отключены, контекст оставлен без слушателей', () => {
    let t = 0; const flows = []
    warmKeptCapture(Ctx, {}, { onFlow: ms => flows.push(ms), now: () => t, setTimer: () => 1, clearTimer() {} })
    expect(keptCapture()).toEqual({ state: 'running', users: 1 })
    const node = Ctx.last.node
    t = 400; node.onaudioprocess(chunk(0))
    expect(flows).toEqual([])
    t = 900; node.onaudioprocess(chunk(0.01))
    expect(flows).toEqual([900])
    expect(Ctx.off).toBe(2)
    expect(keptCapture()).toEqual({ state: 'running', users: 0 })
    expect(Ctx.made).toBe(1)
  })
  it('звука нет — по сроку прогрев снимается сам; stop() повторно безопасен', () => {
    let fire = null
    const stop = warmKeptCapture(Ctx, {}, { setTimer: fn => { fire = fn; return 1 }, clearTimer() {} })
    fire(); stop()
    expect(keptCapture()).toEqual({ state: 'running', users: 0 })
  })
  it('нет потока — ничего не создаётся', () => {
    warmKeptCapture(Ctx, null)()
    expect(Ctx.made).toBe(0)
  })
})
