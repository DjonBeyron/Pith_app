import { describe, it, expect, vi } from 'vitest'
import { purgeVoiceTrash } from './dialogVoiceTrash.js'

describe('очистка корзины озвучки при записи диалога', () => {
  const dlg = { id: 'd1', voice: { hi: { url: 'keep' }, yo: { url: 'new' } } }
  it('удаляет только то, чего нет в dialog.voice; не удавшееся остаётся в корзине', async () => {
    const save = vi.fn(async () => {})
    const remove = vi.fn(async u => { if (u === 'bad') throw new Error('x') })
    const r = await purgeVoiceTrash(dlg, { load: async () => ['old', 'keep', 'bad'], save, remove })
    expect(remove.mock.calls.map(c => c[0])).toEqual(['old', 'bad'])
    expect(save).toHaveBeenCalledWith(dlg, ['bad'])
    expect(r).toEqual({ removed: 1, left: 1 })
  })
  it('пустая карта voice или нет диалога — ничего не удаляет', async () => {
    const remove = vi.fn(); const load = vi.fn(async () => ['old'])
    await purgeVoiceTrash({ id: 'd1', voice: {} }, { load, save: vi.fn(), remove })
    await purgeVoiceTrash({ id: 'd1' }, { load, save: vi.fn(), remove })
    expect(remove).not.toHaveBeenCalled()
  })
  it('сбой чтения корзины не бросает', async () => {
    await expect(purgeVoiceTrash(dlg, { load: async () => { throw new Error('rls') }, save: vi.fn(), remove: vi.fn() })).resolves.toEqual({ removed: 0, left: 0 })
  })
})
