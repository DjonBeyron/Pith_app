import { describe, it, expect, vi } from 'vitest'
import { voiceLag } from './dialogBufferAudio.js'
import { createBufferAudio, loadVoiceBuffer, voiceBuffer, dropVoiceBuffers, HOLD_LEAD_MS, HOLD_EARLY_MS } from './dialogBufferAudio.js'

function setup({ started = true } = {}) {
  const ctl = { opts: null, time: 0, stops: 0, holds: [], released: 0 }
  const play = vi.fn((buf, opts) => { ctl.opts = opts; if (started) { opts.onStart(); opts.onResult({ play: 'started' }) } return true })
  const a = createBufferAudio({ preMs: 0,
    latency: () => 0,
    bufferOf: s => (s === 'blob:a' ? { duration: 2 } : null), play, stop: () => { ctl.stops += 1 }, ctxTime: () => ctl.time,
    hold: { holdFor: ms => { ctl.holds.push(ms); return () => { ctl.released += 1 } } }, setTick: () => 1, clearTick: () => {},
  })
  const seen = []
  for (const ev of ['playing', 'ended', 'error']) a.addEventListener(ev, () => seen.push(ev))
  return { a, ctl, play, seen }
}

describe('dialogBufferAudio — «<audio>» поверх буферов игры', () => {
  it('play: окно речи на длину файла, буфер игре на 1×, событие playing, часы идут по времени контекста', async () => {
    const { a, ctl, play, seen } = setup()
    a.src = 'blob:a'
    await a.play()
    expect(ctl.holds).toEqual([2000 - HOLD_EARLY_MS]) // окно речи кончается раньше реплики: микрофон успевает вернуться
    expect(play.mock.calls[0][1]).toMatchObject({ rate: 1, gain: 1 })
    expect(seen).toEqual(['playing']); expect(a.paused).toBe(false); expect(a.duration).toBe(2)
    ctl.time = 0.5; expect(a.currentTime).toBe(0.5)
  })

  it('замедленная реплика: играет растянутый буфер на 1×, окно речи — на его длину, часы идут в секундах исходного файла; смена адреса сбрасывает темп', async () => {
    const ctl = { time: 0, holds: [] }
    const slowBuf = { duration: 2.5 }
    const play = vi.fn((buf, opts) => { opts.onStart(); opts.onResult({ play: 'started' }); return true })
    const a = createBufferAudio({ preMs: 0, leadMs: 0, latency: () => 0, bufferOf: () => ({ duration: 2 }), slowOf: (s, r) => (r === 0.8 ? slowBuf : null), play, stop: () => {}, ctxTime: () => ctl.time,
      hold: { holdFor: ms => { ctl.holds.push(ms); return () => {} } }, setTick: () => 1, clearTick: () => {} })
    a.src = 'blob:a'; a.playbackRate = 0.8
    await a.play()
    expect(play.mock.calls[0][0]).toBe(slowBuf); expect(play.mock.calls[0][1]).toMatchObject({ rate: 1 }); expect(ctl.holds).toEqual([2500 - HOLD_EARLY_MS]); expect(a.duration).toBe(2)
    ctl.time = 1; expect(a.currentTime).toBeCloseTo(0.8, 5)
    a.src = 'blob:b'; expect(a.playbackRate).toBe(1)
    a.playbackRate = 0.5; ctl.time = 0; await a.play() // растянуть не вышло — обычным темпом
    expect(play.mock.calls[1][0]).toEqual({ duration: 2 }); ctl.time = 1; expect(a.currentTime).toBe(1)
  })

  it('конец буфера: ended, окно речи закрыто, позиция — конец файла', async () => {
    const { a, ctl, seen } = setup()
    a.src = 'blob:a'; await a.play()
    ctl.opts.onEnd()
    expect(seen).toEqual(['playing', 'ended']); expect(a.paused).toBe(true); expect(a.currentTime).toBe(2); expect(ctl.released).toBe(1)
  })

  it('pause посреди реплики: буферы остановлены, ended не приходит (конец оборванного буфера не считается)', async () => {
    const { a, ctl, seen } = setup()
    a.src = 'blob:a'; await a.play()
    const old = ctl.opts
    a.pause(); old.onEnd()
    expect(ctl.stops).toBe(1); expect(seen).toEqual(['playing']); expect(ctl.released).toBe(1)
  })

  it('окно речи только что выключило дорожку микрофона: буфер стартует через HOLD_LEAD_MS, окно длиннее на столько же; дорожка уже выключена — сразу', async () => {
    let held = false, run = null
    const ctl = { holds: [], waits: [] }
    const play = vi.fn((buf, opts) => { opts.onStart(); opts.onResult({ play: 'started' }); return true })
    const a = createBufferAudio({ preMs: 0,
      latency: () => 0, bufferOf: () => ({ duration: 2 }), play, stop: () => {}, ctxTime: () => 0, setTick: () => 1, clearTick: () => {},
      hold: { active: () => held, holdFor: ms => { ctl.holds.push(ms); held = true; return () => {} } },
      setLater: (fn, ms) => { run = fn; ctl.waits.push(ms); return 7 }, clearLater: () => { run = null },
    })
    a.src = 'blob:a'
    const p = a.play()
    expect(ctl.holds).toEqual([2000 + HOLD_LEAD_MS - HOLD_EARLY_MS]); expect(ctl.waits).toEqual([HOLD_LEAD_MS]); expect(play).not.toHaveBeenCalled(); expect(a.paused).toBe(true)
    run(); await p
    expect(play).toHaveBeenCalledTimes(1); expect(a.paused).toBe(false)
    a.src = 'blob:b'; await a.play() // дорожка уже выключена (окно открыто): без задержки
    expect(ctl.holds.at(-1)).toBe(2000 - HOLD_EARLY_MS); expect(ctl.waits).toEqual([HOLD_LEAD_MS]); expect(play).toHaveBeenCalledTimes(2)
  })

  it('pause во время ожидания старта: буфер не играет, обещание play отклонено AbortError', async () => {
    let held = false, run = null
    const play = vi.fn(() => true)
    const a = createBufferAudio({ preMs: 0,
      latency: () => 0, bufferOf: () => ({ duration: 2 }), play, stop: () => {}, ctxTime: () => 0, setTick: () => 1, clearTick: () => {},
      hold: { active: () => held, holdFor: () => { held = true; return () => { held = false } } }, setLater: fn => { run = fn; return 7 }, clearLater: () => { run = null },
    })
    a.src = 'blob:a'
    const p = a.play()
    a.pause()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    expect(run).toBe(null); expect(play).not.toHaveBeenCalled(); expect(held).toBe(false)
  })

  it('нет буфера: error и отказ NotSupportedError — движок сцены уйдёт на запасной путь', async () => {
    const { a, seen } = setup()
    a.src = 'blob:zzz'
    await expect(a.play()).rejects.toMatchObject({ name: 'NotSupportedError' })
    expect(seen).toEqual(['error']); expect(a.error).toEqual({ code: 4 })
  })

  it('звук игры не запустился (контекст завис): отказ, окно речи закрыто', async () => {
    const { a, ctl } = setup({ started: false })
    a.src = 'blob:a'
    const p = a.play()
    ctl.opts.onResult({ play: 'ctx-stuck', error: 'AudioContext не запущен' })
    await expect(p).rejects.toMatchObject({ name: 'NotAllowedError' })
    expect(ctl.released).toBe(1)
  })

  it('«без звука»: громкость буфера 0', async () => {
    const { a, play } = setup()
    a.src = 'blob:a'; a.muted = true; await a.play()
    expect(play.mock.calls[0][1].gain).toBe(0)
  })
})

describe('буферы озвучки сцены', () => {
  it('файл декодируется один раз на адрес; сброс очищает', async () => {
    const decode = vi.fn(async () => ({ duration: 1, numberOfChannels: 1, sampleRate: 44100, getChannelData: () => new Float32Array(8) }))
    const o = { bytes: async () => new ArrayBuffer(8), decode, on: () => true }
    const [x, y] = await Promise.all([loadVoiceBuffer('blob:q', o), loadVoiceBuffer('blob:q', o)])
    expect(x).toBe(y); expect(decode).toHaveBeenCalledTimes(1); expect(voiceBuffer('blob:q')).toBe(x)
    dropVoiceBuffers(); expect(voiceBuffer('blob:q')).toBeNull()
  })
  it('нет Web Audio или файл не декодируется — null (голос пойдёт через <audio>)', async () => {
    expect(await loadVoiceBuffer('blob:w', { on: () => false })).toBeNull()
    expect(await loadVoiceBuffer('blob:e', { bytes: async () => { throw new Error('сеть') }, on: () => true })).toBeNull()
  })
  it('v3.3.478: часы отстают на цепочку громкости + задержку вывода (нет данных — 40 мс) + ручной сдвиг', () => {
    expect(voiceLag({ outputLatency: 0.1, baseLatency: 0.01 }, 0)).toBeCloseTo(0.13)
    expect(voiceLag({}, 0)).toBeCloseTo(0.06); expect(voiceLag(null, 40)).toBeCloseTo(0.1); expect(voiceLag({}, -300)).toBe(0)
  })
  it('после тишины — «разгон»: сначала тихий шум PRE_MS, потом голос; реплика сразу за прошлой — без разгона', async () => {
    let t = 0
    const laters = [], pres = [], starts = []
    const buf = { duration: 1 }
    const a = createBufferAudio({ bufferOf: () => buf, play: (b, o) => { starts.push(o); o.onStart(); return true }, stop() {}, ctxTime: () => 0, latency: () => 0, hold: null, setTick: () => 1, clearTick() {}, pre: ms => pres.push(ms), nowMs: () => t, setLater: (fn, ms) => { laters.push([fn, ms]); return 1 }, clearLater() {} })
    a.src = 'blob:1'
    const p = a.play()
    expect(pres).toEqual([350]); expect(starts).toHaveLength(0); expect(laters[0][1]).toBe(350)
    laters[0][0](); await p
    expect(starts).toHaveLength(1)
    t = 1000; starts[0].onEnd() // реплика кончилась
    t = 1500; a.src = 'blob:2'; await a.play() // следующая — через 0,5 с: вывод «тёплый»
    expect(pres).toHaveLength(1); expect(starts).toHaveLength(2)
  })
})

describe('первая реплика после запуска звука — без окна речи (первое «Hi»)', () => {
  it('freeFirst: 1 — у первой реплики дорожку микрофона не выключают, у второй окно речи как обычно', async () => {
    const holds = []
    const a = createBufferAudio({ preMs: 0, leadMs: 0, freeFirst: 1, latency: () => 0, bufferOf: () => ({ duration: 2 }), play: (b, o) => { o.onStart(); return true }, stop() {}, ctxTime: () => 0,
      hold: { active: () => false, holdFor: ms => { holds.push(ms); return () => {} } }, setTick: () => 1, clearTick() {} })
    a.src = 'blob:a'
    await a.play()
    expect(holds).toEqual([])
    await a.play()
    expect(holds).toEqual([2000 - HOLD_EARLY_MS])
  })
})

describe('подводка репетиции → фраза без задержки', () => {
  it('holdThrough: окно речи не кончается раньше и закрывается с отсрочкой — следующая реплика стартует без HOLD_LEAD_MS', async () => {
    let held = 0; const holds = [], laters = []
    const a = createBufferAudio({ preMs: 0, latency: () => 0, bufferOf: () => ({ duration: 1 }), play: (b, o) => { o.onStart(); return true }, stop() {}, ctxTime: () => 0, setTick: () => 1, clearTick() {},
      hold: { active: () => held > 0, holdFor: ms => { holds.push(ms); held += 1; let open = true; return () => { if (open) { open = false; held -= 1 } } } },
      setLater: (fn, ms) => { laters.push([fn, ms]); return laters.length }, clearLater() {} })
    a.src = 'blob:lead'; a.holdThrough = true
    const p1 = a.play(); laters.shift()[0](); await p1 // первая: окно только что открылось — старт через HOLD_LEAD_MS
    expect(holds[0]).toBe(1000 + HOLD_LEAD_MS + 150)
    a.src = 'blob:phrase' // обрыв подводки: окно закрывается не сразу
    expect(held).toBe(1)
    await a.play() // фраза стартует сразу: отложенного старта нет
    expect(laters.map(l => l[1])).toEqual([150])
    laters[0][0]()
    expect(held).toBe(1)
  })
})
