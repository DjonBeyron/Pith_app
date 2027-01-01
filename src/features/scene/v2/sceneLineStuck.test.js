import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { makeScenePlayLine } from './scenePlayLine.js'
import { createDirector } from './directorCore.js'
import { GUARD_MARGIN_MS, RETRY_DELAY_MS } from './audioLine.js'

// Жалоба владельца (iPhone, слайд Пита, v3.3.619): «Пит сказал "Привет" и завис». Какой бы ни была причина на устройстве, сцена обязана
// идти дальше: у каждой реплики сторож. Здесь настоящие режиссёр, плеер реплики и audioLine на поддельном элементе — по одному сценарию
// отказа ВТОРОЙ реплики на каждый тест: play() отклонён, play() не отвечает и событий нет, звук пошёл, а ended не пришёл, ошибка файла.
const WAIT = 2500
const scene = {
  characters: { a: { voice: { pitch: 1, rate: 1 } } }, options: { loop: false },
  timeline: ['Привет!', 'Я Пит.', 'Давай сыграем.'].map((text, i) => ({ who: 'a', text, audioUrl: `https://r2/${i}.mp3`, wordTimings: [{ word: text, start: 0, end: 0.5 }] })),
}

// Поддельный media-элемент: play() ведёт себя по сценарию для текущего src; events — что придёт после удачного play()
function fakeAudio(script) {
  const ls = {}
  const a = {
    src: '', muted: false, currentTime: 0, duration: NaN, paused: true, playbackRate: 1, plays: [],
    addEventListener: (e, f) => { (ls[e] ??= new Set()).add(f) }, removeEventListener: (e, f) => ls[e]?.delete(f),
    fire: e => [...(ls[e] ?? [])].forEach(f => f()), pause() { a.paused = true }, load() {},
    play() {
      a.plays.push(a.src); a.paused = false
      const how = script(a.src, a.plays.filter(s => s === a.src).length)
      if (how === 'reject') return Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' }))
      if (how === 'hang') return new Promise(() => {})
      if (how === 'error') { setTimeout(() => { a.error = { code: 4 }; a.fire('error') }, 10); return Promise.resolve() }
      setTimeout(() => a.fire('playing'), 10)
      if (how !== 'no-ended') setTimeout(() => a.fire('ended'), 500)
      return Promise.resolve()
    },
  }
  return a
}

function run(script) {
  const audio = fakeAudio(script), seen = [], fails = []
  const opts = { sound: true, rate: 1, lowPower: true, audioWaitMs: WAIT, mouthOnlyWithSound: true }
  const player = makeScenePlayLine({
    scene, opts: () => opts, getMouthEl: () => null, setMode: () => {}, onFallback: i => { if (i) fails.push(`${i.index}:${i.reason}`) },
    cache: { resolve: () => null, pin: () => {}, prefetch: () => {} }, getAudio: () => audio, allowed: () => false, logFallback: null,
  })
  const d = createDirector({ timeline: scene.timeline, loop: false, playLine: player.playLine, onChange: s => seen.push(`${s.status}:${s.index}`) })
  d.play()
  return { audio, seen, fails, d }
}
const second = how => (src, n) => (src.endsWith('/1.mp3') ? (typeof how === 'function' ? how(n) : how) : 'ok')

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('сцена не зависает на второй реплике', () => {
  it('всё хорошо: три реплики подряд на ОДНОМ элементе, каждая по разу', async () => {
    const r = run(() => 'ok')
    await vi.advanceTimersByTimeAsync(2000)
    expect(r.audio.plays).toEqual(['https://r2/0.mp3', 'https://r2/1.mp3', 'https://r2/2.mp3'])
    expect(r.d.getState().status).toBe('ended')
    expect(r.fails).toEqual([])
  })

  it('play() второй реплики отклонён (NotAllowedError): она сразу доигрывается по времени, третья звучит, первая не повторяется', async () => {
    const r = run(second('reject'))
    await vi.advanceTimersByTimeAsync(600)
    expect(r.fails).toEqual(['1:not-allowed'])
    expect(r.d.getState().index).toBe(1)
    await vi.advanceTimersByTimeAsync(6000)
    expect(r.d.getState().status).toBe('ended')
    expect(r.audio.plays.filter(s => s.endsWith('/0.mp3')).length).toBe(1)
    expect(r.audio.plays.at(-1)).toBe('https://r2/2.mp3')
  })

  it('play() не отвечает и событий нет: сторож ждёт WAIT, один повтор, ещё WAIT — и сцена идёт дальше', async () => {
    const r = run(second('hang'))
    await vi.advanceTimersByTimeAsync(500 + WAIT + RETRY_DELAY_MS + WAIT - 100)
    expect(r.d.getState().index, 'ещё ждёт').toBe(1)
    expect(r.fails).toEqual([])
    await vi.advanceTimersByTimeAsync(200)
    expect(r.fails).toEqual(['1:load-timeout'])
    await vi.advanceTimersByTimeAsync(6000)
    expect(r.d.getState().status).toBe('ended')
    expect(r.audio.plays.filter(s => s.endsWith('/0.mp3')).length).toBe(1)
  })

  it('первая попытка не ответила, повтор зазвучал — реплика звучит, отказа нет', async () => {
    const r = run(second(n => (n === 1 ? 'hang' : 'ok')))
    await vi.advanceTimersByTimeAsync(600 + WAIT + RETRY_DELAY_MS + 600)
    expect(r.fails).toEqual([])
    expect(r.d.getState().index).toBe(2)
  })

  it('звук пошёл, а ended не пришёл: конец по запасному таймеру (длительность + запас)', async () => {
    const r = run(second('no-ended'))
    await vi.advanceTimersByTimeAsync(600 + 500 + GUARD_MARGIN_MS - 100)
    expect(r.d.getState().index).toBe(1)
    await vi.advanceTimersByTimeAsync(300)
    expect(r.d.getState().index).toBe(2)
    expect(r.fails).toEqual([])
  })

  it('файл второй реплики не читается (ошибка декодера): реплика идёт по времени, сцена доходит до конца', async () => {
    const r = run(second('error'))
    await vi.advanceTimersByTimeAsync(700)
    expect(r.fails).toEqual(['1:media-error-4'])
    await vi.advanceTimersByTimeAsync(6000)
    expect(r.d.getState().status).toBe('ended')
  })

  it('без audioWaitMs ожидание прежнее (7 с): другие сцены не изменились', async () => {
    const audio = fakeAudio(() => 'hang'); const fails = []
    const player = makeScenePlayLine({
      scene, opts: () => ({ sound: true, rate: 1, lowPower: true }), getMouthEl: () => null, setMode: () => {}, onFallback: i => { if (i) fails.push(i.reason) },
      cache: { resolve: () => null, pin: () => {}, prefetch: () => {} }, getAudio: () => audio, allowed: () => false, logFallback: null,
    })
    player.playLine(scene.timeline[0], 0, { onEnd: () => {} })
    await vi.advanceTimersByTimeAsync(2 * WAIT + RETRY_DELAY_MS + 500)
    expect(fails).toEqual([])
    await vi.advanceTimersByTimeAsync(14000)
    expect(fails).toEqual(['load-timeout'])
  })
})
