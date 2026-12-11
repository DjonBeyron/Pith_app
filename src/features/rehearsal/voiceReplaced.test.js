import { describe, it, expect, vi, beforeEach } from 'vitest'
import { voicePitLines, voiceMissingPitLines } from './rehearsalVoice.js'
import { dropReplaced, usedUrls } from './voiceReplaced.js'
import { REHEARSAL_LINES } from './rehearsalLines.js'
import { CAT_LINES } from '../player/modules/rotate-phone/wordLaneCatLines.js'
import { voicePhrase, phraseKey } from '../game2/game2Phrase.js'

// Переозвучка стирает прежний файл из R2 только после записи нового, только при смене адреса, и не трогает общий файл.
const [A, B] = CAT_LINES.filter(d => !d.text.includes('{')).slice(0, 2)
const speak = async () => ({ file: new Blob(['x']), wordTimings: [] })
let n, calls
beforeEach(() => { n = 0; calls = []; vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL() {} }) })
const mk = (value, extra = {}) => ({ speak, upload: async () => { n++; return `new/${n}.mp3` }, probe: async () => 2, load: async () => value, save: async v => { calls.push(['save', v]) }, remove: async u => { calls.push(['remove', u]) }, loadVoice: async () => {}, ...extra })

describe('удаление прежней озвучки', () => {
  it('прежний файл удаляется ПОСЛЕ записи нового, адрес сменился', async () => {
    const r = await voicePitLines({ ids: [A.id], ...mk({ lines: { [A.id]: { text: A.text, url: 'old/a.mp3', duration: 1 } } }) })
    expect(r.done).toBe(1)
    expect(calls.map(c => c[0])).toEqual(['save', 'remove']); expect(calls[1][1]).toBe('old/a.mp3')
  })
  it('общий файл у двух реплик не удаляется; нет прежнего файла — удалять нечего', async () => {
    await voicePitLines({ ids: [A.id], ...mk({ lines: { [A.id]: { text: A.text, url: 'same.mp3', duration: 1 }, [B.id]: { text: B.text, url: 'same.mp3', duration: 1 } } }) })
    expect(calls.filter(c => c[0] === 'remove')).toEqual([])
    calls = []
    await voicePitLines({ ids: [A.id], ...mk({ lines: {} }) })
    expect(calls.map(c => c[0])).toEqual(['save'])
  })
  it('сбой записи — ничего не удаляется; сбой удаления не роняет прогон; сбой одной реплики не мешает остальным', async () => {
    await expect(voicePitLines({ ids: [A.id], ...mk({ lines: { [A.id]: { text: A.text, url: 'old/a.mp3' } } }, { save: async () => { throw new Error('rls') } }) })).rejects.toThrow('rls')
    expect(calls).toEqual([])
    n = 0
    const bad = mk({ lines: { [A.id]: { text: A.text, url: 'old/a.mp3' }, [B.id]: { text: B.text, url: 'old/b.mp3' } } }, { remove: async () => { throw new Error('r2') }, upload: async () => { if (++n === 1) throw new Error('boom'); return 'new/ok.mp3' } })
    const r = await voicePitLines({ ids: [A.id, B.id], ...bad })
    expect(r.done).toBe(1); expect(r.failed[A.id]).toBe('boom')
  })
  it('«озвучить недостающие» заменяет устаревший файл и тоже стирает старый', async () => {
    const d = REHEARSAL_LINES.find(x => !x.text.includes('{'))
    await voiceMissingPitLines({ ...mk({ lines: { [d.id]: { text: d.text, url: 'stale.mp3', said: 'другой текст' } } }) })
    expect(calls).toEqual([expect.arrayContaining(['save']), ['remove', 'stale.mp3']])
  })
  it('dropReplaced: оставшиеся адреса не трогает, дубликаты стирает один раз', async () => {
    const rm = vi.fn(async () => {})
    expect(await dropReplaced(['a', 'a', 'b', null], ['b'], rm)).toBe(1); expect(rm).toHaveBeenCalledTimes(1)
    expect(usedUrls({ lines: { x: { url: 'u' }, y: {} } })).toEqual(['u'])
  })
  it('фраза «Мини-игры 2.0»: прежний файл фразы стирается после записи', async () => {
    const old = { [phraseKey('We leave')]: { text: 'We leave', url: 'old/p.mp3' } }
    await voicePhrase('We leave', { speak, upload: async () => 'new/p.mp3', probe: async () => 1, load: async () => old, save: async () => calls.push(['save']), remove: async u => calls.push(['remove', u]) })
    expect(calls).toEqual([['save'], ['remove', 'old/p.mp3']])
  })
})
