import { describe, it, expect, vi } from 'vitest'
import { createDialogSound, soundOn, setSoundOn } from './dialogSound.js'

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }

function setup({ on = { mic: true, loud: true }, ctxState = 'running', mediaSource = true } = {}) {
  const calls = []
  const ctx = { state: ctxState, ...(mediaSource ? { createMediaElementSource: vi.fn(() => ({ connect: vi.fn(), disconnect: vi.fn() })) } : {}) }
  const el = { setAttribute: vi.fn(), style: {}, play: vi.fn(() => Promise.resolve()), pause: vi.fn(), remove: vi.fn() }
  const fake = { pause: vi.fn(), isBufferAudio: true }
  const buffers = new Map()
  const vis = { fn: null }
  const deps = {
    start: () => { calls.push('start'); return Promise.resolve({ mic: 'granted', needsTap: false }) },
    restart: why => { calls.push(`restart:${why}`); return Promise.resolve({ ok: true }) },
    end: () => calls.push('end'), shut: why => calls.push(`shut:${why}`),
    getGameMic: () => 'STREAM', readMicGain: () => 2, getGameCtx: () => ctx, unlockGameCtx: () => { calls.push('ctx.unlock') },
    outputOf: () => ({ node: 'out' }), setSceneAudioOverride: vi.fn(), setGameMounted: v => calls.push(`mounted:${v}`), stopGameBuffers: () => calls.push('stop-buffers'), holdReset: () => calls.push('hold.reset'),
    loadBuffer: s => { buffers.set(s, { duration: 1 }); return Promise.resolve(buffers.get(s)) }, bufferOf: s => buffers.get(s) ?? null, dropBuffers: () => { buffers.clear(); calls.push('drop-buffers') }, bufferAudio: () => fake,
  }
  const doc = { createElement: () => el, body: { appendChild: vi.fn() }, visibilityState: 'visible', addEventListener: (_n, fn) => { vis.fn = fn }, removeEventListener: () => { vis.fn = null } }
  const sound = createDialogSound({ deps, doc, isOn: name => on[name], log: () => {}, setTimer: () => 0 })
  const hide = () => { doc.visibilityState = 'hidden'; vis.fn?.(); doc.visibilityState = 'visible' }
  return { sound, calls, ctx, el, fake, deps, buffers, hide, lastOverride: () => deps.setSceneAudioOverride.mock.calls.at(-1)?.[0] }
}

describe('dialogSound — звук сцены финала от актуальной игры «Встряхни память»', () => {
  it('тап по звонку: запуск звука игры (startGameAudio), игра «смонтирована», озвучка декодируется в буферы', async () => {
    const t = setup()
    const ready = t.sound.begin({ srcs: ['blob:a', 'blob:b'] })
    expect(t.calls).toEqual(['mounted:true', 'start'])
    await new Promise(r => setTimeout(r, 0)) // буферы грузятся по одному, не разом в тапе
    expect([...t.buffers.keys()]).toEqual(['blob:a', 'blob:b'])
    expect((await ready).mic).toBe('granted')
    expect(t.sound.mic.getStream()).toBe('STREAM'); expect(t.sound.mic.getGain()).toBe(2)
  })

  it('окно комментария закрыто после того, как распознаватель отпустил микрофон игры: звук игры всё равно перезапускается (владелец 2026-12-17: «звук всей игры пропал»)', async () => {
    const t = setup()
    t.sound.begin({ srcs: [] }); await flush()
    t.sound.mic.release('системное распознавание')
    t.calls.length = 0
    t.sound.reopen('комментарий к логам')
    expect(t.calls).toEqual(['mounted:true', 'restart:комментарий к логам'])
    expect(t.sound.mic.getStream()).not.toBeNull()
  })
  it('окно комментария открыто — голоса финала заглушены; закрыто — возвращаются после перезапуска звука игры', async () => {
    const t = setup(); const hushed = []
    t.deps.hushClean = (_ctx, on) => hushed.push(on)
    t.sound.begin({ srcs: [] }); await flush()
    t.sound.hush(true)
    expect(hushed).toEqual([true]); expect(t.el.muted).toBe(true)
    t.sound.reopen(); await flush()
    expect(hushed).toEqual([true, false]); expect(t.el.muted).toBe(false)
  })
  it('сцена звук игры не запускала — закрытие окна комментария его и не запускает', () => {
    const t = setup({ on: { mic: false, loud: false } })
    t.sound.begin({ srcs: [] }); t.calls.length = 0
    t.sound.reopen()
    expect(t.calls).toEqual(['ctx.unlock'])
  })

  it('реплика 1× с готовым буфером идёт буфером игры; замедленная — свой <audio> в цепочке; чужой адрес — общий <audio>', () => {
    const t = setup()
    t.sound.begin({ srcs: ['blob:a'] })
    expect(t.sound.prepare('blob:a', 1)).toBe('buffer'); expect(t.lastOverride()).toBe(t.fake)
    expect(t.sound.prepare('blob:a', 0.88)).toBe('slow'); expect(t.lastOverride()).toBe(t.el); expect(t.fake.pause).toHaveBeenCalled()
    expect(t.sound.prepare('https://r2/x.mp3', 0.88)).toBe('audio'); expect(t.lastOverride()).toBeNull()
  })

  it('контекст игры не работает — реплика идёт общим <audio>, диалог не встаёт', () => {
    const t = setup()
    t.sound.begin({ srcs: ['blob:a'] })
    t.ctx.state = 'interrupted'
    expect(t.sound.prepare('blob:a', 1)).toBe('audio'); expect(t.lastOverride()).toBeNull()
  })

  it('пока идёт запуск, распознаватель ждёт поток игры, а не открывает свой', async () => {
    const t = setup()
    t.sound.begin()
    const s = t.sound.mic.getStream()
    expect(typeof s.then).toBe('function'); expect(await s).toBe('STREAM')
    await flush()
    expect(t.sound.mic.getStream()).toBe('STREAM')
    expect(t.calls).toContain('hold.reset') // окно речи снято: дорожка включена к ответу ученика
  })

  it('возврат из фона: первое касание перезапускает звук игры (restartGameAudio); без ухода в фон касания ничего не делают', async () => {
    const t = setup()
    t.sound.begin(); await flush()
    t.sound.gesture(); expect(t.calls.filter(c => c.startsWith('restart'))).toEqual([])
    t.hide(); expect(t.fake.pause).toHaveBeenCalled()
    t.sound.gesture(); t.sound.gesture()
    expect(t.calls.filter(c => c.startsWith('restart'))).toEqual(['restart:возврат в сцену финала'])
  })

  it('уход со сцены: голоса остановлены, буферы сброшены, звук игры закрыт, общий <audio> возвращён', () => {
    const t = setup()
    t.sound.begin({ srcs: ['blob:a'] }); t.sound.prepare('blob:a', 1)
    t.sound.end()
    expect(t.calls.slice(-4)).toEqual(['stop-buffers', 'drop-buffers', 'end', 'mounted:false'])
    expect(t.lastOverride()).toBeNull()
    expect(t.sound.mic.getStream()).toBeNull()
    expect(t.sound.prepare('blob:a', 1)).toBe('audio')
  })

  it('выключатели: без «микрофона» игру не запускаем, без «громкости» голоса по-старому', () => {
    const t = setup({ on: { mic: false, loud: false } })
    t.sound.begin({ srcs: ['blob:a'] })
    expect(t.calls).toEqual(['ctx.unlock'])
    expect(t.sound.prepare('blob:a', 1)).toBe('audio')
    expect(t.sound.mic.getStream()).toBeNull()
  })

  it('системное распознавание: звук игры и поток закрываются совсем', () => {
    const t = setup()
    t.sound.begin()
    t.sound.mic.release('системное распознавание')
    expect(t.calls.slice(-2)).toEqual(['shut:системное распознавание', 'mounted:false'])
    expect(t.sound.mic.getStream()).toBeNull()
  })

  it('настройки включены по умолчанию и запоминаются', () => {
    const s = store()
    expect(soundOn('mic', s)).toBe(true)
    setSoundOn('mic', false, s); expect(soundOn('mic', s)).toBe(false); expect(soundOn('loud', s)).toBe(true)
  })
  it('v3.3.474 «Мия молчит»: поздний ответ открытия тишиной не ставит на паузу и не убирает элемент, уже отданный реплике', async () => {
    for (const ok of [true, false]) {
      const t = setup()
      let done; t.el.play = vi.fn(() => new Promise((res, rej) => { done = ok ? res : rej }))
      t.sound.begin({ srcs: [] })
      expect(t.sound.prepare('blob:mia', 0.88)).toBe('slow') // реплика взяла элемент раньше, чем ответил play() тишины
      done(); await flush()
      expect(t.el.pause).not.toHaveBeenCalled(); expect(t.el.remove).not.toHaveBeenCalled()
      expect(t.sound.prepare('blob:mia', 0.88)).toBe('slow')
    }
  })

  it('v3.3.474: реплика 1× ждёт свой буфер (wait) и идёт буфером игры; замедленная и готовая не ждут', async () => {
    const t = setup()
    let load; t.deps.loadBuffer = s => new Promise(r => { load = () => { t.buffers.set(s, { duration: 1 }); r() } })
    t.sound.begin({ srcs: [] })
    let waited = false
    const w = t.sound.wait('blob:mia', 1).then(() => { waited = true })
    await flush(); expect(waited).toBe(false)
    load(); await w
    expect(t.sound.prepare('blob:mia', 1)).toBe('buffer')
    let fast = false; t.sound.wait('blob:mia', 1).then(() => { fast = true }); t.sound.wait('blob:x', 0.88).then(() => {}); await flush(); expect(fast).toBe(true)
  })
})
