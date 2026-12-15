import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { slug, mins, setVerdict, mossCmd, addRecording, MAX_SET_FILE, syncMossRoles } from './mossControl.js'
import { cleanStyle, styleBody, STYLE } from './voiceStyle.js'
import { localTtsCfg, setLocalTtsCfg, localTtsUrl, localEngine, setLocalEngine, generateSpeechLocal } from '../localTtsApi.js'

// В тестах хранилища браузера нет — простая замена: настройки движков лежат в нём
beforeEach(() => { const m = new Map(); vi.stubGlobal('localStorage', { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }) })
afterEach(() => vi.unstubAllGlobals())

describe('MOSS — кто какой голос хранится на ПК', () => {
  const voices = [{ code: 'voice-2' }, { code: 'voice-5' }]
  it('на ПК записан голос Мии — браузер берёт его оттуда, даже если у него записан другой', () => {
    setLocalTtsCfg({ mia: 'voice-5' }, 'moss')
    expect(syncMossRoles({ mia: 'voice-2' }, voices, () => { throw new Error('не должно звать') })).toEqual({ mia: 'voice-2' })
    expect(localTtsCfg('moss').mia).toBe('voice-2')
  })
  it('на ПК пусто, а в браузере выбран существующий голос — выбор дописывается на ПК', () => {
    setLocalTtsCfg({ mia: 'voice-5' }, 'moss')
    const push = vi.fn()
    expect(syncMossRoles({}, voices, push)).toEqual({})
    expect(push).toHaveBeenCalledWith('mia', 'voice-5')
  })
  it('старый сервер (ролей не знает) и голос, которого уже нет, — ничего не трогаем', () => {
    setLocalTtsCfg({ mia: 'voice-5' }, 'moss')
    const push = vi.fn()
    expect(syncMossRoles(undefined, voices, push)).toEqual({})
    expect(syncMossRoles({ mia: 'gone' }, [{ code: 'x' }], push)).toEqual({})
    expect(push).not.toHaveBeenCalled()
    expect(localTtsCfg('moss').mia).toBe('voice-5')
  })
})

describe('MOSS — второй движок озвучки на ПК', () => {
  it('имя набора и модели — только латиница, цифры и дефис (это имя папки на диске)', () => {
    expect(slug(' Пит Bright 2! ')).toBe('bright-2')
    expect(slug('pit_3e')).toBe('pit_3e')
    expect(slug('Пит')).toBe('')
  })
  it('оценка набора: меньше 20 фраз — нельзя; дальше — по минутам', () => {
    expect(setVerdict(null).ok).toBe(false)
    expect(setVerdict({ clips: 12, seconds: 90 })).toMatchObject({ ok: false })
    expect(setVerdict({ clips: 60, seconds: 300 }).text).toContain('для пробы хватит')
    expect(setVerdict({ clips: 400, seconds: 2400 }).text).toContain('хороший объём')
    expect(mins(754)).toBe('12 мин 34 с')
    expect(mins(42)).toBe('42 с')
  })
  it('команда уходит пускателю на /moss/<команда> с телом', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ moss: {} }) }))
    vi.stubGlobal('fetch', fetchMock)
    await mossCmd('install', { home: 'D:\\pithy-moss' })
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8764/moss/install')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ home: 'D:\\pithy-moss' })
  })
  it('запись для набора: имя, язык и имя файла — в адресе, сам файл — телом; больше 2 ГБ не отправляем', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ name: 'pit', clips: 40 }) }))
    vi.stubGlobal('fetch', fetchMock)
    const file = new File(['x'], 'пит час.wav')
    await addRecording(file, { name: 'pit', lang: 'ru' })
    const [url, opts] = fetchMock.mock.calls[0]
    expect(url).toContain('http://127.0.0.1:8766/datasets?name=pit'); expect(url).toContain('lang=ru'); expect(opts.body).toBe(file)
    expect(() => addRecording({ size: MAX_SET_FILE + 1, name: 'a.wav' }, { name: 'pit' })).toThrow('2 ГБ')
  })
  it('у движков свои настройки, адрес сервера и пределы «как звучит»', () => {
    expect(localEngine()).toBe('qwen'); setLocalEngine('moss'); expect(localEngine()).toBe('moss')
    expect(localTtsUrl('moss')).toBe('http://127.0.0.1:8766'); expect(localTtsUrl()).toBe('http://127.0.0.1:8765')
    setLocalTtsCfg({ pit: 'moss-pit' }, 'moss'); setLocalTtsCfg({ pit: 'qwen-pit' })
    expect(localTtsCfg('moss').pit).toBe('moss-pit'); expect(localTtsCfg().pit).toBe('qwen-pit')
    expect(cleanStyle(null, 'moss')).toEqual(STYLE.moss.def)
    expect(cleanStyle({ temperature: 0.3 }, 'moss').temperature).toBe(0.8) // у MOSS живость ниже 0.8 не ставится
    expect(styleBody(STYLE.moss.def, 'moss')).toEqual({ bright: 0, loud: true, pause: 0.3 })
    expect(styleBody({ temperature: 1.2, top_p: 1 }, 'moss')).toEqual({ temperature: 1.2, top_p: 1, bright: 0, loud: true, pause: 0.3 })
  })
  it('редакторы озвучивают выбранным движком: MOSS — на его сервер, его голосом и его настройками', async () => {
    setLocalEngine('moss'); setLocalTtsCfg({ mia: 'mia48', style: { pit: {}, mia: { temperature: 1.2 } } }, 'moss')
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ audioBase64: btoa('abc'), contentType: 'audio/mpeg', wordTimings: [], voiceId: 'moss:mia48' }) }))
    vi.stubGlobal('fetch', fetchMock)
    const out = await generateSpeechLocal('Hello!', { account: 'mia' })
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8766/tts')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ text: 'Hello!', voice: 'mia48', temperature: 1.2 })
    expect(out.voiceId).toBe('moss:mia48')
  })
})
