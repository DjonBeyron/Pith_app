import { describe, it, expect, vi } from 'vitest'
import { purgeVoiceTrash } from './dialogVoiceTrash.js'
import { foreignVoiceUrls } from './dialogOthers.js'

describe('очистка корзины озвучки при записи диалога', () => {
  const none = async () => new Set()
  const dlg = { id: 'd1', voice: { hi: { url: 'keep' }, yo: { url: 'new' } } }
  it('удаляет только то, чего нет в dialog.voice; не удавшееся остаётся в корзине', async () => {
    const save = vi.fn(async () => {})
    const remove = vi.fn(async u => { if (u === 'bad') throw new Error('x') })
    const r = await purgeVoiceTrash(dlg, { load: async () => ['old', 'keep', 'bad'], save, remove, foreign: none })
    expect(remove.mock.calls.map(c => c[0])).toEqual(['old', 'bad'])
    expect(save).toHaveBeenCalledWith(dlg, ['bad'])
    expect(r).toEqual({ removed: 1, left: 1 })
  })
  it('пустая карта voice или нет диалога — ничего не удаляет', async () => {
    const remove = vi.fn(); const load = vi.fn(async () => ['old'])
    await purgeVoiceTrash({ id: 'd1', voice: {} }, { load, save: vi.fn(), remove, foreign: none })
    await purgeVoiceTrash({ id: 'd1' }, { load, save: vi.fn(), remove, foreign: none })
    expect(remove).not.toHaveBeenCalled()
  })
  it('адрес, нужный финалу другого урока или карте другого id, не удаляется никогда — из корзины уходит без удаления', async () => {
    const save = vi.fn(async () => {}); const remove = vi.fn(async () => {})
    const foreign = lessonId => foreignVoiceUrls(dlg, lessonId, { finals: async id => [{ lessonId: 'L-A', id: 'a', voice: { x: { url: 'a.mp3' } } }].filter(f => f.lessonId !== id), maps: async () => ({ 'pit_dialog_voice_a': { y: { url: 'a-fresh.mp3' } } }) })
    const r = await purgeVoiceTrash(dlg, { lessonId: 'L-B', load: async () => ['a.mp3', 'a-fresh.mp3', 'mine-old.mp3'], save, remove, foreign: (_d, id) => foreign(id) })
    expect(remove.mock.calls.map(c => c[0])).toEqual(['mine-old.mp3'])
    expect(save).toHaveBeenCalledWith(dlg, [])
    expect(r).toEqual({ removed: 1, left: 0, kept: 2 })
  })
  it('не удалось прочитать чужие адреса — не удаляется ничего, корзина остаётся', async () => {
    const save = vi.fn(); const remove = vi.fn()
    const r = await purgeVoiceTrash(dlg, { load: async () => ['old'], save, remove, foreign: async () => { throw new Error('сеть') } })
    expect(remove).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled()
    expect(r).toEqual({ removed: 0, left: 1 })
  })
  it('сбой чтения корзины не бросает', async () => {
    await expect(purgeVoiceTrash(dlg, { load: async () => { throw new Error('rls') }, save: vi.fn(), remove: vi.fn(), foreign: none })).resolves.toEqual({ removed: 0, left: 0 })
  })
})
