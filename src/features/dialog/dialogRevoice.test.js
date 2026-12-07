import { describe, it, expect } from 'vitest'
import { collectVoiceLines, voiceDialog, withSay, sayOf } from './dialogVoice.js'
import { MIKAFE_PARTS } from './engine/mikafeParts.js'

const kit = said => ({ speak: async text => { said.push(text); return { file: new Blob(['x']), wordTimings: [{ w: 'a', t: 0, e: 0.2 }] } }, upload: async () => `url-${said.length}`, probe: async () => 1 })
globalThis.URL.createObjectURL ??= () => 'blob:x'
globalThis.URL.revokeObjectURL ??= () => {}

describe('переозвучка финала (владелец 2026-12-07)', () => {
  const lines = collectVoiceLines(MIKAFE_PARTS)
  const full = Object.fromEntries(lines.map(l => [l.key, { url: 'old', text: l.text, who: l.who }]))
  it('обычный запуск озвученное не трогает; force — заменяет всё', async () => {
    const said = []
    expect((await voiceDialog({ dialog: MIKAFE_PARTS, voice: full, ...kit(said) })).done).toBe(0)
    const r = await voiceDialog({ dialog: MIKAFE_PARTS, voice: full, force: true, ...kit(said) })
    expect(r.done).toBe(lines.length)
    expect(Object.values(r.voice).every(v => v.url !== 'old')).toBe(true)
  })
  it('одна реплика: keys + force — заменяется только она', async () => {
    const said = []; const one = lines[3]
    const r = await voiceDialog({ dialog: MIKAFE_PARTS, voice: full, force: true, keys: [one.key], ...kit(said) })
    expect(said).toEqual([one.text])
    expect(r.voice[one.key].url).toBe('url-1')
    expect(Object.entries(r.voice).filter(([k]) => k !== one.key).every(([, v]) => v.url === 'old')).toBe(true)
  })
  it('«как сказать»: диктору уходит свой текст, запоминается у реплики, тайминги слов не берутся; пустой — вернуть исходный', async () => {
    const said = []; const one = lines[0]
    const map = withSay(full, one.key, 'ПривЕт, как сказать')
    expect(map[one.key].url).toBe('old') // запись остаётся, пока не переозвучат
    const r = await voiceDialog({ dialog: MIKAFE_PARTS, voice: map, force: true, keys: [one.key], ...kit(said) })
    expect(said).toEqual(['ПривЕт, как сказать'])
    expect(sayOf(r.voice, one.key)).toBe('ПривЕт, как сказать')
    expect(r.voice[one.key]).toMatchObject({ text: one.text, words: [] })
    expect(sayOf(withSay(r.voice, one.key, ''), one.key)).toBe('')
  })
})
