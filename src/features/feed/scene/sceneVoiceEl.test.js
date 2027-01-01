import { describe, it, expect, beforeEach, vi } from 'vitest'
import { blessSceneVoice, blessedSceneVoice, subscribeSceneVoice, resetSceneVoice } from './sceneVoiceEl.js'

// Запасной элемент голоса слайда-сцены на iOS (открывается жестом включения звука на видео). Документ — подделка: нужен только <video>
const flush = () => new Promise(r => setTimeout(r, 0))
let proto, doc
beforeEach(() => {
  resetSceneVoice()
  proto = vi.fn(() => Promise.resolve())
  doc = { body: { appendChild: vi.fn() }, createElement: tag => ({ tagName: tag.toUpperCase(), style: {}, src: '', setAttribute: () => {}, remove: () => {}, pause: vi.fn(), play: (...a) => proto(...a) }) }
})
const bless = (deferred = true) => blessSceneVoice({ deferred: () => deferred, doc })

describe('sceneVoiceEl', () => {
  it('вне iOS (аудио сцен открывается тем же жестом) ничего не создаётся', () => {
    bless(false)
    expect(blessedSceneVoice()).toBeNull()
    expect(proto).not.toHaveBeenCalled()
  })

  it('iOS: в жесте приглушённо проигрывается запасной <video> — дальше он выдаётся слайду', async () => {
    const seen = vi.fn(); const off = subscribeSceneVoice(seen)
    bless()
    const el = blessedSceneVoice()
    expect(el?.tagName).toBe('VIDEO')
    expect(el.muted, 'прогрев приглушённый: аудиосессию видео не трогает').toBe(true)
    expect(proto).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenCalled()
    await flush()
    bless() // повторный жест ничего не пересоздаёт
    expect(blessedSceneVoice()).toBe(el); expect(proto).toHaveBeenCalledTimes(1)
    off()
  })

  it('браузер отказал в жесте — элемент не выдаётся', async () => {
    proto.mockImplementation(() => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })))
    bless()
    await flush()
    expect(blessedSceneVoice()).toBeNull()
  })

  it('прогрев прерван не отказом (AbortError: реплика уже сменила src; ошибка файла тишины) — право звучать остаётся', async () => {
    for (const name of ['AbortError', 'NotSupportedError']) {
      resetSceneVoice()
      proto.mockImplementation(() => Promise.reject(Object.assign(new Error('x'), { name })))
      bless()
      await flush()
      expect(blessedSceneVoice()?.tagName, name).toBe('VIDEO')
    }
  })

  it('реплика стартовала сразу за жестом (src уже не тишина) — пауза после прогрева её не обрывает', async () => {
    bless()
    const el = blessedSceneVoice()
    el.src = 'https://r2/line.mp3'
    await flush()
    expect(el.pause).not.toHaveBeenCalled()
    resetSceneVoice(); bless()
    const quiet = blessedSceneVoice()
    await flush()
    expect(quiet.pause, 'на элементе всё ещё тишина — паузу ставим').toHaveBeenCalled()
  })

  it('отказ автозапуска реплики позже (NotAllowedError) — элемент отзывается, подписчики узнают; другие ошибки не отзывают', async () => {
    bless()
    const el = blessedSceneVoice(); const seen = vi.fn(); subscribeSceneVoice(seen)
    proto.mockImplementation(() => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })))
    await el.play().catch(() => {}); await flush()
    expect(blessedSceneVoice()).toBe(el)
    proto.mockImplementation(() => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })))
    await el.play().catch(() => {}); await flush()
    expect(blessedSceneVoice()).toBeNull()
    expect(seen).toHaveBeenCalled()
  })
})
