import { describe, it, expect, vi, afterEach } from 'vitest'
import { launcherStatus, launcherCmd, createLocalVoice, diagnoseLocal, MAX_VOICE_FILE } from './localTtsControl.js'
import { buildLocalTtsReport } from './localTtsReport.js'
import { ttsLogLines } from './localTtsLog.js'
import { generateSpeech } from '../ttsApi.js'

afterEach(() => vi.unstubAllGlobals())
const store = init => { const mem = { ...init }; vi.stubGlobal('localStorage', { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) } }) }

describe('озвучка на ПК: пускатель, пресеты, лог', () => {
  it('команда «запустить» уходит пускателю с моделью', async () => {
    const calls = []
    vi.stubGlobal('fetch', async (url, o) => { calls.push([url, o.method, o.body]); return { ok: true, json: async () => ({ server: 'starting' }) } })
    expect((await launcherCmd('start', '0.6B')).server).toBe('starting')
    expect(calls[0]).toEqual(['http://127.0.0.1:8764/start', 'POST', '{"model":"0.6B"}'])
  })
  it('пускатель молчит — ошибка «нет связи» с пометкой offline; ответ с ошибкой — её текст', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    await expect(launcherStatus()).rejects.toMatchObject({ offline: true })
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 400, json: async () => ({ error: 'сначала установите' }) }))
    await expect(launcherCmd('start')).rejects.toThrow('сначала установите')
    expect(ttsLogLines().some(l => l.includes('сначала установите'))).toBe(true)
  })
  it('голос из записи: файл уходит телом, название и кусок — в адресе; слишком большой файл не отправляется', async () => {
    let got = null
    vi.stubGlobal('fetch', async (url, o) => { got = { url, body: o.body }; return { ok: true, json: async () => ({ code: 'pit', title: 'Пит' }) } })
    const file = new File(['x'], 'a.wav')
    await createLocalVoice(file, { title: 'Пит', start: 12, seconds: 20 })
    expect(got.body).toBe(file)
    expect(decodeURIComponent(got.url)).toContain('title=Пит&text=&start=12&seconds=20')
    await expect(createLocalVoice({ size: MAX_VOICE_FILE + 1 }, { title: 'x' })).rejects.toThrow(/300 МБ/)
  })
  it('длинный текст образца: в адресе только начало, целиком — правкой пресета следом (длинный адрес сервер отвергает)', async () => {
    const calls = []
    vi.stubGlobal('fetch', async (url, o) => { calls.push({ url, method: o.method, body: o.body }); return { ok: true, json: async () => ({ code: 'pit', title: 'Пит', text: 'целиком' }) } })
    const text = 'слово '.repeat(200).trim()
    const v = await createLocalVoice(new File(['x'], 'a.wav'), { title: 'Пит', text })
    expect(calls.length).toBe(2)
    expect(calls[0].url.length).toBeLessThan(2500)
    expect(calls[1].method).toBe('PUT'); expect(calls[1].url).toContain('/voices/pit'); expect(JSON.parse(calls[1].body)).toEqual({ text })
    expect(v.text).toBe('целиком')
  })
  it('причины «нет связи»: телефон; запрет Chrome на локальную сеть; пускатель не поставлен', async () => {
    expect((await diagnoseLocal({ userAgent: 'iPhone Safari/1' }, { protocol: 'https:' }))[0]).toMatch(/телефон/)
    const denied = { userAgent: 'Chrome/142', permissions: { query: async () => ({ state: 'denied' }) } }
    expect((await diagnoseLocal(denied, { protocol: 'https:' }))[0]).toMatch(/запретил/)
    const plain = { userAgent: 'Chrome/142', permissions: { query: async () => { throw new Error('unknown') } } }
    expect((await diagnoseLocal(plain, { protocol: 'https:' }))[0]).toMatch(/install\.bat/)
  })
  it('отчёт в GitHub: состояние, причины, журнал страницы и хвост журнала ПК', async () => {
    const off = await buildLocalTtsReport({ status: async () => { throw new Error('нет связи') }, diagnose: async () => ['пускатель не запущен'], at: new Date('2026-12-07T10:00:00Z') })
    expect(off.name).toBe('pithy-localtts-2026-12-07-10-00-00.txt')
    expect(off.text).toMatch(/НЕТ СВЯЗИ/); expect(off.text).toMatch(/пускатель не запущен/)
    const on = await buildLocalTtsReport({ status: async () => ({ server: 'on' }), log: async () => '[сервер] Готово: cuda' })
    expect(on.text).toMatch(/Готово: cuda/)
  })
  it('выбрано «Мой ПК» — generateSpeech любого редактора уходит на ПК с голосом из настроек вкладки', async () => {
    store({ pithy_tts_provider_v1: 'local', pithy_local_tts_cfg_v1: JSON.stringify({ pit: 'pit-calm', mia: 'mia-2', timings: false, style: { pit: { temperature: 1.1, bright: 3 } } }) })
    const sent = []
    vi.stubGlobal('fetch', async (url, o) => { sent.push([url, JSON.parse(o.body)]); return { ok: true, json: async () => ({ audioBase64: btoa('a'), contentType: 'audio/mpeg', wordTimings: [{ w: 'Hi', t: 0, e: 0.3 }] }) } })
    const r = await generateSpeech('Hi')
    await generateSpeech('Hello', { account: 'mia', voiceId: 'eleven-id' })
    expect(sent.map(s => s[1].voice)).toEqual(['pit-calm', 'mia-2'])
    expect(sent[0]).toEqual(['http://127.0.0.1:8765/tts', { text: 'Hi', voice: 'pit-calm', timings: false, temperature: 1.1, bright: 3, loud: true }])
    expect(r.wordTimings).toHaveLength(1)
  })
})
