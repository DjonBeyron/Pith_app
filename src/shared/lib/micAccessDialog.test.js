import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { confirmMicForDialog, confirmMicBeforeStart } from './micAccess.js'
import { gameMicAlive, isGameMicIdle, shutGameMic } from './gameMic.js'
import { MIC_GRANTED_KEY } from './micGrantFlag.js'

const track = () => ({ readyState: 'live', muted: false, enabled: true, stop() { this.readyState = 'ended' }, addEventListener() {}, getSettings: () => ({}) })
let asked
beforeEach(() => {
  asked = vi.fn(async () => { const t = track(); return { getTracks: () => [t] } })
  vi.stubGlobal('navigator', { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5, mediaDevices: { getUserMedia: asked } })
})
afterEach(() => { shutGameMic('тест'); vi.unstubAllGlobals() })
const store = granted => ({ getItem: k => (granted && k === MIC_GRANTED_KEY ? '1' : null), setItem() {} })

describe('микрофон в тапе «Начать» у финала-диалога', () => {
  it('тап урока с игрой на iPhone оставляет поток живым и включённым — это и видел финал', async () => {
    await confirmMicBeforeStart()
    expect([gameMicAlive(), isGameMicIdle()]).toEqual([true, false])
  })
  it('финал: доступ уже давали — ничего не открываем; ни разу — спрашиваем', async () => {
    expect(await confirmMicForDialog(undefined, store(true))).toBe('granted')
    expect(asked).not.toHaveBeenCalled()
    expect(gameMicAlive()).toBe(false)
    expect(await confirmMicForDialog(undefined, store(false))).toBe('granted')
    expect(asked).toHaveBeenCalledTimes(1)
  })
})
