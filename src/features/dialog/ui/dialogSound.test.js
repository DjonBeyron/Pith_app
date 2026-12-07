import { describe, it, expect, vi } from 'vitest'
import { createDialogSound, soundOn, setSoundOn } from './dialogSound.js'

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

function setup({ on = { mic: true, loud: true }, ctxState = 'running', mediaSource = true } = {}) {
  const calls = []
  const ctx = { state: ctxState, resume: vi.fn(() => Promise.resolve()), ...(mediaSource ? { createMediaElementSource: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() })) } : {}) }
  const el = { setAttribute: vi.fn(), style: {}, play: vi.fn(() => Promise.resolve()), pause: vi.fn(), remove: vi.fn() }
  const deps = {
    gameAudioSession: { begin: () => calls.push('session.begin'), end: () => calls.push('session.end') },
    openGameMic: () => { calls.push('mic.open'); return Promise.resolve('granted') },
    getGameMic: () => 'STREAM', closeGameMic: () => calls.push('mic.close'), shutGameMic: () => calls.push('mic.shut'),
    readMicGain: () => 2, getGameCtx: () => ctx, unlockGameCtx: () => { calls.push('ctx.unlock'); return Promise.resolve('running') },
    outputOf: () => ({ node: 'out' }), setSceneAudioOverride: vi.fn(),
  }
  const doc = { createElement: () => el, body: { appendChild: vi.fn() } }
  const sound = createDialogSound({ deps, doc, isOn: name => on[name], log: () => {} })
  return { sound, calls, ctx, el, deps }
}

describe('dialogSound — звук сцены финала как в игре', () => {
  it('тап по звонку: сессия → микрофон игры → контекст; голос подключён к цепочке громкости', () => {
    const { sound, calls, deps, el } = setup()
    sound.begin()
    expect(calls).toEqual(['session.begin', 'mic.open', 'ctx.unlock'])
    expect(deps.setSceneAudioOverride).toHaveBeenCalledWith(el)
    expect(sound.loud()).toBe(true)
    expect(sound.mic.getStream()).toBe('STREAM')
    expect(sound.mic.getGain()).toBe(2)
  })

  it('до тапа и после ухода потока игры распознавателю не даём — он откроет свой', () => {
    const { sound, calls, deps } = setup()
    expect(sound.mic.getStream()).toBeNull()
    sound.begin(); sound.end()
    expect(calls.slice(-2)).toEqual(['mic.close', 'session.end'])
    expect(deps.setSceneAudioOverride).toHaveBeenLastCalledWith(null)
    expect(sound.mic.getStream()).toBeNull()
  })

  it('выключатели: без «микрофона» сессию и поток не трогаем, без «громкости» голос по-старому', () => {
    const { sound, calls, deps } = setup({ on: { mic: false, loud: false } })
    sound.begin()
    expect(calls).toEqual(['ctx.unlock'])
    expect(deps.setSceneAudioOverride).not.toHaveBeenCalled()
  })

  it('озвучка не прогрета или нет Web Audio — громкость не подключаем', () => {
    const a = setup(); a.sound.begin({ warmed: false }); expect(a.sound.loud()).toBe(false)
    const b = setup({ mediaSource: false }); b.sound.begin(); expect(b.sound.loud()).toBe(false)
  })

  it('контекст игры уснул — перед репликой голос возвращается на общий <audio>', () => {
    const { sound, ctx, deps } = setup()
    sound.begin()
    sound.check(); expect(sound.loud()).toBe(true)
    ctx.state = 'interrupted'
    sound.check()
    expect(sound.loud()).toBe(false)
    expect(deps.setSceneAudioOverride).toHaveBeenLastCalledWith(null)
  })

  it('системное распознавание: поток игры закрывается по-настоящему и больше не отдаётся', () => {
    const { sound, calls } = setup()
    sound.begin()
    sound.mic.release('системное распознавание')
    expect(calls.slice(-2)).toEqual(['mic.shut', 'session.end'])
    expect(sound.mic.getStream()).toBeNull()
  })

  it('настройки включены по умолчанию и запоминаются', () => {
    const s = store()
    expect(soundOn('mic', s)).toBe(true)
    setSoundOn('mic', false, s); expect(soundOn('mic', s)).toBe(false); expect(soundOn('loud', s)).toBe(true)
  })
})
