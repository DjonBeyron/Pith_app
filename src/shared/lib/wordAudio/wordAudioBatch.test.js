import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../debug.js', () => ({ dbg: () => {} }))
const mocks = vi.hoisted(() => ({ cache: new Map(), deleted: [], order: [], upsertError: null, uploads: 0 }))
vi.mock('../../api/supabase.js', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: null } }) },
    from: () => ({ upsert: (row) => ({ select: () => ({ single: async () => {
      mocks.order.push('upsert')
      return mocks.upsertError ? { data: null, error: { message: mocks.upsertError } } : { data: row, error: null }
    } }) }) }),
  },
}))
vi.mock('../r2.js', () => ({
  uploadToR2: async () => `https://r2/new${++mocks.uploads}.mp3`,
  deleteFromR2: async (url) => { mocks.order.push(`delete:${url}`); mocks.deleted.push(url); if (mocks.failDelete) throw new Error('r2 down') },
}))

const { wordsToVoice, runWordBatch } = await import('./wordAudioBatch.js')
const api = await import('./wordAudioApi.js')

const items = [{ key: 'cat', text: 'cat' }, { key: 'dog', text: 'dog' }]

describe('wordsToVoice', () => {
  const lib = new Map([['cat', { url: 'u' }]])
  it('без force готовое не трогает', () => expect(wordsToVoice(items, lib)).toEqual([items[1]]))
  it('force озвучивает и готовые', () => expect(wordsToVoice(items, lib, true)).toEqual(items))
})

describe('runWordBatch', () => {
  it('сбой слова не останавливает остальные', async () => {
    const generate = vi.fn(async key => { if (key === 'cat') throw new Error('boom') })
    const r = await runWordBatch(items, { generate })
    expect(generate).toHaveBeenCalledTimes(2)
    expect(r).toEqual({ made: 1, failed: { cat: 'boom' } })
  })
  it('отмена прерывает очередь', async () => {
    const generate = vi.fn(async () => {})
    let n = 0
    await runWordBatch(items, { generate, isCancelled: () => n++ >= 1 })
    expect(generate).toHaveBeenCalledTimes(1)
  })
})

describe('saveWordAudio: замена файла', () => {
  beforeEach(() => { mocks.deleted.length = 0; mocks.order.length = 0; mocks.upsertError = null; mocks.failDelete = false; mocks.uploads = 0 })
  const blob = new Blob(['x'], { type: 'audio/mpeg' })
  const seed = async url => { mocks.upsertError = null; await api.saveWordAudio({ key: 'cat', text: 'cat', blob }); mocks.deleted.length = 0; mocks.order.length = 0; void url }

  it('прежний файл удаляется ПОСЛЕ записи нового и только при смене url', async () => {
    await seed()
    const prev = api.cachedWordAudio().get('cat').url
    await api.saveWordAudio({ key: 'cat', text: 'cat', blob })
    expect(mocks.order).toEqual(['upsert', `delete:${prev}`])
  })
  it('сбой записи в базу: старый файл цел, удаляется только новый', async () => {
    await seed()
    const prev = api.cachedWordAudio().get('cat').url
    mocks.upsertError = 'rls'
    await expect(api.saveWordAudio({ key: 'cat', text: 'cat', blob })).rejects.toThrow('rls')
    expect(mocks.deleted).not.toContain(prev)
    expect(api.cachedWordAudio().get('cat').url).toBe(prev)
  })
  it('сбой удаления старого файла не роняет сохранение', async () => {
    await seed()
    mocks.failDelete = true
    await expect(api.saveWordAudio({ key: 'cat', text: 'cat', blob })).resolves.toBeTruthy()
  })
})
