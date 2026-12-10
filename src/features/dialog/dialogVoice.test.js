import { describe, it, expect, vi } from 'vitest'
import { voiceKey, spokenText, collectVoiceLines, voiceStats, withVoice, voiceDialog } from './dialogVoice.js'
import { MIKAFE } from './engine/mikafeSample.js'

describe('collectVoiceLines', () => {
  const lines = collectVoiceLines(MIKAFE)
  it('собирает все реплики Мии: вопросы, возвраты, реакции, реакции по умолчанию', () => {
    const mia = lines.filter(l => l.who === 'mia').map(l => l.text)
    expect(mia).toContain('Welcome to Mikafe. The best cafe in town, obviously. What would you like?')
    expect(mia).toContain('Only cheese? And Tom? He likes pepperoni.')   // echo-реплика интента
    expect(mia).toContain('A pizza. Of course.')                                      // recast
    expect(mia).toContain('Sorry, I did not catch that.')                        // реплика по умолчанию
    expect(mia).toContain('Take your time.')                                     // реакция на боковой ответ
    expect(mia).toContain('Of course.')
  })
  it('реплики Пита: подколки по ступеням и подсказки (начало / фраза без дырки / образец)', () => {
    const pit = lines.filter(l => l.who === 'pit').map(l => l.text)
    expect(pit).toContain('Уже подсказка? Ладно, ладно, начни с')
    expect(pit).toContain("I'm trying")
    expect(pit).toContain("I'm trying to please")            // «___» не говорим
    expect(pit).toContain("I'm trying to please both")
  })
  it('приветствие Пита в мини-чате тоже озвучивается', () => {
    expect(lines.find(l => l.text === 'Нужна помощь? Пиши мне')).toMatchObject({ who: 'pit' })
  })
  it('без повторов и без дырок', () => {
    const keys = lines.map(l => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(lines.some(l => l.text.includes('_'))).toBe(false)
  })
  it('ключ — текст без регистра и лишних пробелов', () => {
    expect(voiceKey('  Hello   World ')).toBe('hello world')
    expect(voiceKey('I am ___')).toBe('i am')
    expect(spokenText('a pizza ___')).toBe('a pizza')
  })
})

describe('voiceStats / withVoice', () => {
  it('считает озвученное и оставшиеся символы', () => {
    const all = collectVoiceLines(MIKAFE)
    const first = all[0]
    const s0 = voiceStats(MIKAFE, {})
    expect(s0.mia.done + s0.pit.done).toBe(0)
    expect(s0.chars).toBe(all.reduce((n, l) => n + l.text.length, 0))
    const s1 = voiceStats(MIKAFE, { [first.key]: { url: 'https://x.r2.dev/a.mp3' } })
    expect(s1.mia.done + s1.pit.done).toBe(1)
    expect(s1.chars).toBe(s0.chars - first.text.length)
  })
  it('реплика получает аудио, тайминги и длительность по тексту', () => {
    const voice = { 'hi there': { url: 'https://x.r2.dev/a.mp3', words: [{ word: 'hi', start: 0, end: 0.3 }], duration: 1.2 } }
    expect(withVoice({ text: 'Hi there', who: 'npc' }, voice)).toMatchObject({ audio: 'https://x.r2.dev/a.mp3', duration: 1.2, words: [{ word: 'hi' }] })
    expect(withVoice({ text: 'Other' }, voice)).toEqual({ text: 'Other' })
    expect(withVoice(null, voice)).toBeNull()
  })
})

describe('voiceDialog', () => {
  const file = new File(['x'], 'a.mp3', { type: 'audio/mpeg' })
  const mk = () => ({
    speak: vi.fn(async () => ({ file, wordTimings: [{ w: 'hi', t: 0 }] })),
    upload: vi.fn(async () => 'https://media.example.com/a.mp3'),
    probe: vi.fn(async () => 1.5),
  })
  const tiny = { format: 'pit-dialog', v: 1, id: 't', start: 'a', turns: [{ id: 'a', ask: ['Hello!'], intents: [{ id: 'x', say: 'hi', react: ['Nice!'] }] }] }
  it('Мию озвучивает голосом Мии (аккаунт mia), Пита — основным; уже озвученное пропускает', async () => {
    const deps = mk()
    const r = await voiceDialog({ dialog: tiny, voice: {}, ...deps, only: null })
    const calls = deps.speak.mock.calls
    expect(calls.find(c => c[0] === 'Hello!')[1]).toMatchObject({ account: 'mia' })
    expect(calls.find(c => c[0] === 'Уже подсказка? Ладно, ладно, начни с')).toHaveLength(1) // без голоса — основной
    expect(r.voice['hello!']).toMatchObject({ url: 'https://media.example.com/a.mp3', duration: 1.5, who: 'mia' })
    expect(r.voice['hello!'].words[0]).toMatchObject({ word: 'hi' })
    const again = mk()
    const r2 = await voiceDialog({ dialog: tiny, voice: r.voice, ...again })
    expect(again.speak).not.toHaveBeenCalled()
    expect(r2.done).toBe(0)
  })
  it('ошибка одной реплики не останавливает остальные, удачные сохраняются сразу', async () => {
    const deps = mk()
    deps.speak.mockImplementation(async text => { if (text === 'Hello!') throw new Error('402'); return { file, wordTimings: [] } })
    const saves = []
    const r = await voiceDialog({ dialog: tiny, voice: {}, ...deps, onSave: m => saves.push(Object.keys(m).length) })
    expect(r.failed['hello!']).toBe('402')
    expect(r.voice['nice!'].url).toBeTruthy()
    expect(saves.length).toBe(r.done)
  })
  it('only: озвучить только Мию или только Пита', async () => {
    const deps = mk()
    const r = await voiceDialog({ dialog: tiny, voice: {}, ...deps, only: 'mia' })
    expect(Object.values(r.voice).every(v => v.who === 'mia')).toBe(true)
  })
  it('карта после каждой реплики и в итоге — новый объект (экран кладёт её в состояние: тот же объект счётчик не обновил бы)', async () => {
    const dialog = { turns: [{ id: 'a', ask: [{ text: 'One.' }, { text: 'Two.' }], intents: [] }] }
    const seen = []
    const r = await voiceDialog({ dialog, voice: {}, only: 'mia', speak: async () => ({ file: new Blob(['x']), wordTimings: [] }), upload: async () => 'https://r2/x.mp3', probe: async () => 1, onSave: m => { seen.push(m) } })
    expect(seen.length).toBeGreaterThan(1)
    expect(new Set(seen).size).toBe(seen.length); expect(seen).not.toContain(r.voice)
    expect(Object.keys(seen[0]).length).toBe(1); expect(Object.keys(r.voice).length).toBe(seen.length)
  })
})
