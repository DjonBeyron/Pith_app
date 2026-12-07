import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateSpeechLocal, ttsProvider, setTtsProvider } from './localTtsApi.js'

afterEach(() => { vi.unstubAllGlobals(); try { localStorage.clear() } catch { /* нет хранилища */ } })

describe('локальная озвучка', () => {
  it('шлёт текст и голос (Мия / Пит) и возвращает файл той же формы, что ElevenLabs', async () => {
    const calls = []
    vi.stubGlobal('fetch', async (url, opts) => { calls.push([url, JSON.parse(opts.body)]); return { ok: true, json: async () => ({ audioBase64: btoa('abc'), contentType: 'audio/mpeg', wordTimings: [] }) } })
    const r = await generateSpeechLocal('Hi!', { account: 'mia' })
    await generateSpeechLocal('Привет')
    expect(calls[0]).toEqual(['http://127.0.0.1:8765/tts', { text: 'Hi!', voice: 'mia', timings: true }])
    expect(calls[1][1].voice).toBe('pit')
    expect(r.file.type).toBe('audio/mpeg')
    expect(r.wordTimings).toEqual([])
  })
  it('сервер выключен — понятная ошибка', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    await expect(generateSpeechLocal('Hi')).rejects.toThrow(/Озвучка ПК/)
  })
  it('выбор «чем озвучивать» запоминается', () => {
    const mem = {}
    vi.stubGlobal('localStorage', { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) }, clear: () => {} })
    expect(ttsProvider()).toBe('eleven')
    setTtsProvider('local')
    expect(ttsProvider()).toBe('local')
  })
})
