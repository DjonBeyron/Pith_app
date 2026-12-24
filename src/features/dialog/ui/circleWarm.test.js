import { describe, it, expect, vi } from 'vitest'
import { createCircleWarm } from './circleWarm.js'

function setup({ src = 'blob:first', elSrc = '', paused = true } = {}) {
  const logs = []
  let settle = null
  const el = {
    src: elSrc, paused, muted: false, currentTime: 0, readyState: 0,
    play: vi.fn(() => { el.paused = false; return new Promise((ok, no) => { settle = { ok, no } }) }), pause: vi.fn(() => { el.paused = true }),
    removeAttribute: vi.fn(() => { el.src = '' }), load: vi.fn(),
  }
  let owner = 0
  const own = { claim: () => ++owner, owns: (_e, t) => t === owner }
  const unlock = vi.fn()
  const w = createCircleWarm({ url: 'u1', srcOf: u => (u === 'u1' ? src : u === 'u2' ? 'blob:second' : null), getEl: () => el, cache: { resolve: () => null }, unlock, own, log: (k, d) => logs.push(d), now: () => 0 })
  return { w, el, logs, unlock, done: async (ok = true) => { ok ? settle.ok() : settle.no({ name: 'NotAllowedError' }); await Promise.resolve(); await Promise.resolve() }, take: () => { owner++ } }
}

describe('прогрев первой реплики кружка в тапе', () => {
  it('запускает файл без звука; пока прогрев идёт, первая реплика получает тот же src', () => {
    const { w, el } = setup()
    expect(w.warm('в тапе')).toBe('запущен')
    expect(el.src).toBe('blob:first'); expect(el.muted).toBe(true); expect(el.play).toHaveBeenCalledTimes(1)
    expect(w.srcOf('u1')).toBe('blob:first'); expect(w.srcOf('u2')).toBe('blob:second')
    expect(w.warm('в тапе')).toBe('уже идёт'); expect(el.play).toHaveBeenCalledTimes(1)
  })

  it('прогрев завершился раньше режиссёра — элемент НЕ остаётся на паузе в нуле с тем же src (iPhone отдал бы ended сразу): src снят, load()', async () => {
    const { w, el, done, logs } = setup()
    w.warm('в тапе'); await done()
    expect(el.pause).toHaveBeenCalled(); expect(el.removeAttribute).toHaveBeenCalledWith('src'); expect(el.load).toHaveBeenCalled()
    expect(el.src).toBe(''); expect(el.muted).toBe(false)
    expect(logs[0]).toContain('элемент освобождён')
  })

  it('реплика забрала элемент раньше конца прогрева — его не трогаем', async () => {
    const { w, el, done, take, logs } = setup()
    w.warm('в тапе'); take(); await done()
    expect(el.pause).not.toHaveBeenCalled(); expect(el.removeAttribute).not.toHaveBeenCalled(); expect(el.src).toBe('blob:first')
    expect(logs[0]).toContain('элемент уже у реплики')
  })

  it('элемент занят другим звуком — не трогаем; прогрев тишиной (data:) занятостью не считается', () => {
    const busy = setup({ elSrc: 'blob:other', paused: false })
    expect(busy.w.warm('в тапе')).toBe('элемент занят'); expect(busy.el.play).not.toHaveBeenCalled(); expect(busy.el.src).toBe('blob:other')
    const prime = setup({ elSrc: 'data:audio/wav;base64,AA', paused: false })
    expect(prime.w.warm('в тапе')).toBe('запущен')
  })

  it('тап: файл есть — тишиной элемент не перебиваем и запускаем файл в жесте; тап по играющему кружку ничего не делает; файла нет — обычная разблокировка', () => {
    const { w, el, unlock } = setup()
    w.tapBefore('idle'); expect(unlock).toHaveBeenCalledWith({ keepMain: true })
    w.tapAfter(); expect(el.play).toHaveBeenCalledTimes(1); expect(el.muted).toBe(true)
    w.tapBefore('playing'); w.tapAfter(); expect(el.play).toHaveBeenCalledTimes(1); expect(unlock).toHaveBeenCalledTimes(1)
    const none = setup({ src: null })
    none.w.tapBefore('idle'); expect(none.unlock).not.toHaveBeenCalled()
    none.w.tapAfter(); expect(none.el.play).not.toHaveBeenCalled()
  })
})
