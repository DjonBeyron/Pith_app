import { describe, it, expect, vi } from 'vitest'
import { makeScenePlayLine, directOnly } from './scenePlayLine.js'
import { audioTyped } from './sceneAudioCache.js'
import { audioDiag } from './sceneTrace.js'

// «Слышу только привет» (журнал владельца, iPhone, v3.3.620): реплики слайда Пита шли через запасной <video> ленты. Первая играла по
// ссылке и была слышна; вторая и третья — из кэша подкачки (blob без аудио-типа) — «звучали» по событиям, но молча. Правило: элементу
// <video> blob не даём никогда (только ссылка — единственный путь, слышимость которого подтверждена), а blob кэша всегда с аудио-типом.
const line = { who: 'a', text: 'Я Пит', audioUrl: 'https://r2/1.mp3' }
const scene = { characters: { a: { voice: { pitch: 1, rate: 1 } } }, options: {}, timeline: [line] }

function play(audio, o = {}) {
  const el = { m: 'closed', getAttribute() { return this.m }, setAttribute(k, v) { this.m = v } }
  const cache = { resolve: vi.fn(() => 'blob:cached'), typeOf: () => 'audio/mpeg', pin: vi.fn(), prefetch: vi.fn() }
  const playAudio = vi.fn(() => () => {})
  const opts = { sound: true, rate: 1, lowPower: false, audioSrcOf: null, ...o }
  makeScenePlayLine({ scene, opts: () => opts, getMouthEl: () => el, setMode: () => {}, cache, getAudio: () => audio, allowed: () => true, speak: vi.fn(), playAudio, timers: { setInterval: () => 1, clearInterval: () => {} } })
    .playLine(line, 0, { onEnd: () => {} })
  return { src: playAudio.mock.calls[0][2].src, cache }
}

describe('реплика сцены на запасном <video> ленты — только по ссылке', () => {
  it('directOnly: <video> — да, <audio> и подделки тестов — нет', () => {
    expect(directOnly({ tagName: 'VIDEO' })).toBe(true); expect(directOnly({ tagName: 'video' })).toBe(true)
    expect(directOnly({ tagName: 'AUDIO' })).toBe(false); expect(directOnly({})).toBe(false); expect(directOnly(null)).toBe(false)
  })
  it('<video>: blob из кэша подкачки не подставляется — играет ссылка', () => {
    const r = play({ tagName: 'VIDEO' })
    expect(r.src).toBeNull()
    expect(r.cache.resolve).not.toHaveBeenCalled()
  })
  it('<video>: и выданный снаружи blob (audioSrcOf — пакет озвучки урока) не подставляется', () => {
    expect(play({ tagName: 'VIDEO' }, { audioSrcOf: () => 'blob:pack' }).src).toBeNull()
  })
  it('<audio> (уроки, общий элемент сцен): blob из кэша играет, как раньше', () => {
    expect(play({ tagName: 'AUDIO' }).src).toBe('blob:cached')
    expect(play({ tagName: 'AUDIO' }, { audioSrcOf: () => 'blob:pack' }).src).toBe('blob:pack')
  })
})

describe('audioTyped — blob кэша всегда с аудио-типом', () => {
  const type = (t, url) => audioTyped(new Blob(['x'], t ? { type: t } : {}), url).type
  it('тип не пришёл или не аудио — ставим по расширению, по умолчанию audio/mpeg', () => {
    expect(type('', 'https://r2/a.mp3')).toBe('audio/mpeg')
    expect(type('application/octet-stream', 'https://r2/a.mp3?v=2')).toBe('audio/mpeg')
    expect(type('binary/octet-stream', 'https://r2/a')).toBe('audio/mpeg')
    expect(type('', 'https://r2/a.wav')).toBe('audio/wav')
    expect(type('', 'https://r2/a.m4a')).toBe('audio/mp4')
  })
  it('аудио-тип сервера не трогаем; не Blob — возвращаем как есть', () => {
    const b = new Blob(['x'], { type: 'audio/ogg' })
    expect(audioTyped(b, 'https://r2/a.mp3')).toBe(b)
    expect(audioTyped(null, 'u')).toBeNull()
  })
})

describe('audioDiag — что пишем в журнал про элемент на каждой реплике', () => {
  it('тег, громкость и счётчики декодера, если они есть у браузера', () => {
    const s = audioDiag({ tagName: 'VIDEO', volume: 1, muted: false, audioTracks: { length: 1 }, webkitAudioDecodedByteCount: 4096, videoWidth: 0 })
    expect(s).toContain('video'); expect(s).toContain('vol=1'); expect(s).toContain('дорожек=1'); expect(s).toContain('декодировано=4096')
  })
  it('полей нет — строка короткая, без undefined', () => {
    const s = audioDiag({ tagName: 'AUDIO', volume: 0.5 })
    expect(s).toContain('audio'); expect(s).not.toContain('undefined'); expect(s).not.toContain('NaN')
    expect(typeof audioDiag(null)).toBe('string')
  })
})
