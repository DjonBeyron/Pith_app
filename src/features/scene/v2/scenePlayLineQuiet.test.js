import { describe, it, expect, vi } from 'vitest'
import { makeScenePlayLine } from './scenePlayLine.js'

// Правило слайда Пита (opts.mouthOnlyWithSound): рот двигается, только пока реплика реально слышна — звук включён и играет её файл.
// Без звука (файл идёт приглушённым), без файла и когда файл не завёлся — рот закрыт, а реплика идёт по времени как обычно.
const scene = {
  characters: { a: { voice: { pitch: 1, rate: 1 } } },
  options: { loop: false },
  timeline: [{ who: 'a', text: 'Привет', audioUrl: 'https://r2/0.mp3' }, { who: 'a', text: 'Я Пит' }],
}

function harness(o = {}) {
  const el = { m: 'closed', getAttribute() { return this.m }, setAttribute(k, v) { this.m = v } }
  let audioCbs = null, speechCbs = null
  const opts = { sound: true, rate: 1, lowPower: false, ...o }
  const tick = []
  const player = makeScenePlayLine({
    scene, opts: () => opts, getMouthEl: () => el, setMode: () => {},
    cache: { resolve: () => null, pin: () => {}, prefetch: () => {} }, getAudio: () => ({}), allowed: () => true,
    playAudio: vi.fn((line, a, cbs) => { audioCbs = cbs; return () => {} }), speak: vi.fn((t, v, cbs) => { speechCbs = cbs; return () => {} }),
    timers: { setInterval: fn => { tick.push(fn); return 1 }, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {} }, logFallback: null,
  })
  return { player, el, opts, audio: () => audioCbs, speech: () => speechCbs, tick }
}

describe('scenePlayLine — рот только под звук (mouthOnlyWithSound)', () => {
  it('звук включён, файл играет: липсинк двигает рот', () => {
    const h = harness({ mouthOnlyWithSound: true })
    h.player.playLine(scene.timeline[0], 0, { onEnd: () => {} })
    h.audio().applyMouth('open')
    expect(h.el.m).toBe('open')
  })

  it('звук выключен (файл идёт приглушённым): рот закрыт, что бы ни просил липсинк', () => {
    const h = harness({ mouthOnlyWithSound: true, sound: false })
    h.player.playLine(scene.timeline[0], 0, { onEnd: () => {} })
    expect(h.audio().muted).toBe(true)
    for (const s of ['open', 'wide', 'round']) { h.audio().applyMouth(s); expect(h.el.m).toBe('closed') }
  })

  it('звук выключили посреди реплики — рот закрывается на следующем же шаге липсинка', () => {
    const h = harness({ mouthOnlyWithSound: true })
    h.player.playLine(scene.timeline[0], 0, { onEnd: () => {} })
    h.audio().applyMouth('open')
    h.opts.sound = false
    h.audio().applyMouth('wide')
    expect(h.el.m).toBe('closed')
  })

  it('файл не завёлся (отказ автозапуска) или реплика не озвучена: идёт по таймеру, рот закрыт', () => {
    const h = harness({ mouthOnlyWithSound: true })
    const onEnd = vi.fn()
    h.player.playLine(scene.timeline[0], 0, { onEnd })
    h.audio().onFail('NotAllowedError')
    h.speech().onWord?.(); h.tick.forEach(fn => fn())
    expect(h.el.m).toBe('closed')
    h.speech().onEnd()
    expect(onEnd).toHaveBeenCalledTimes(1) // реплика всё равно доходит до конца
    h.player.playLine(scene.timeline[1], 1, { onEnd: () => {} })
    h.speech().onWord?.(); h.tick.forEach(fn => fn())
    expect(h.el.m).toBe('closed')
  })

  it('без правила (по умолчанию) всё как раньше: рот двигается и без звука', () => {
    const h = harness({ sound: false })
    h.player.playLine(scene.timeline[0], 0, { onEnd: () => {} })
    h.audio().applyMouth('open')
    expect(h.el.m).toBe('open')
  })
})
