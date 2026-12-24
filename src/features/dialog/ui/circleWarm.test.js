import { describe, it, expect, vi } from 'vitest'
import { createCircleWarm } from './circleWarm.js'

function setup({ src = 'blob:first', elSrc = '', paused = true } = {}) {
  const logs = []
  let settle = null
  const el = { src: elSrc, paused, muted: false, currentTime: 0, readyState: 0, play: vi.fn(() => { el.paused = false; return new Promise((ok, no) => { settle = { ok, no } }) }), pause: vi.fn(() => { el.paused = true }) }
  let owner = 0
  const own = { claim: () => ++owner, owns: (_e, t) => t === owner }
  const unlock = vi.fn()
  const w = createCircleWarm({ url: 'u1', srcOf: u => (u === 'u1' ? src : u === 'u2' ? 'blob:second' : null), getEl: () => el, cache: { resolve: () => null }, unlock, own, log: (k, d) => logs.push(d), now: () => 0 })
  return { w, el, logs, unlock, done: async (ok = true) => { ok ? settle.ok() : settle.no({ name: 'NotAllowedError' }); await Promise.resolve(); await Promise.resolve() }, take: () => { owner++ } }
}

describe('прогрев первой реплики кружка', () => {
  it('без звука запускает файл на элементе, потом пауза в нуле и звук возвращён; первая реплика получает тот же src', async () => {
    const { w, el, done, logs } = setup()
    expect(w.warm('до тапа')).toBe('запущен')
    expect(el.src).toBe('blob:first'); expect(el.muted).toBe(true); expect(el.play).toHaveBeenCalledTimes(1)
    await done()
    expect(el.pause).toHaveBeenCalled(); expect(el.muted).toBe(false); expect(el.currentTime).toBe(0)
    expect(w.srcOf('u1')).toBe('blob:first'); expect(w.srcOf('u2')).toBe('blob:second')
    expect(logs[0]).toContain('ok')
  })

  it('реплика забрала элемент раньше конца прогрева — на паузу её не ставим', async () => {
    const { w, el, done, take, logs } = setup()
    w.warm('в тапе'); take(); await done()
    expect(el.pause).not.toHaveBeenCalled()
    expect(logs[0]).toContain('элемент уже у реплики')
  })

  it('элемент занят другим звуком — не трогаем; прогрев тишиной (data:) занятостью не считается', () => {
    const busy = setup({ elSrc: 'blob:other', paused: false })
    expect(busy.w.warm('до тапа')).toBe('элемент занят'); expect(busy.el.play).not.toHaveBeenCalled(); expect(busy.el.src).toBe('blob:other')
    const prime = setup({ elSrc: 'data:audio/wav;base64,AA', paused: false })
    expect(prime.w.warm('до тапа')).toBe('запущен')
  })

  it('тап: до обработчика кружка — тишиной не перебиваем прогретый элемент, после — запуск в жесте; тап по играющему кружку ничего не делает', async () => {
    const { w, el, done, unlock } = setup()
    w.warm('до тапа'); await done()
    w.tapBefore('idle'); expect(unlock).toHaveBeenCalledWith({ keepMain: true })
    w.tapAfter(); expect(el.play).toHaveBeenCalledTimes(2); expect(el.muted).toBe(true)
    w.tapBefore('playing'); w.tapAfter(); expect(el.play).toHaveBeenCalledTimes(2)
    const cold = setup()
    cold.w.tapBefore('idle'); expect(cold.unlock).toHaveBeenCalledWith({ keepMain: true }) // до тапа не грели, но файл есть — в жесте запустится он
    cold.w.tapAfter(); expect(cold.el.play).toHaveBeenCalledTimes(1)
    const none = setup({ src: null })
    none.w.tapBefore('idle'); expect(none.unlock).not.toHaveBeenCalled() // файла нет — обычная разблокировка кружка тишиной
    none.w.tapAfter(); expect(none.el.play).not.toHaveBeenCalled()
  })

  it('до тапа: ждёт, пока файл скачается; после тапа сам больше не греет', () => {
    vi.useFakeTimers()
    let ready = false
    const el = { src: '', paused: true, play: vi.fn(() => new Promise(() => {})), pause() {} }
    const w = createCircleWarm({ url: 'u1', srcOf: () => (ready ? 'blob:1' : null), getEl: () => el, cache: { resolve: () => null }, unlock() {}, own: { claim: () => 1, owns: () => true }, log() {}, now: () => 0 })
    w.auto(100)
    vi.advanceTimersByTime(600); expect(el.play).not.toHaveBeenCalled()
    ready = true; vi.advanceTimersByTime(400); expect(el.play).toHaveBeenCalledTimes(1)
    const w2 = createCircleWarm({ url: 'u1', srcOf: () => 'blob:1', getEl: () => el, cache: { resolve: () => null }, unlock() {}, own: { claim: () => 1, owns: () => true }, log() {}, now: () => 0 })
    w2.auto(100); w2.tapBefore('idle'); vi.advanceTimersByTime(500); expect(el.play).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
