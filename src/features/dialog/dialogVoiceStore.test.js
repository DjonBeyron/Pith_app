import { describe, it, expect, vi } from 'vitest'
import { voiceKeyOf, trashKeyOf, loadDialogVoice, saveDialogVoice, loadVoiceTrash, addToVoiceTrash } from './dialogVoiceStore.js'

describe('dialogVoiceStore', () => {
  const d = { id: 'mikafe-pizza' }
  it('ключ на диалог', () => expect(voiceKeyOf(d)).toBe('pit_dialog_voice_mikafe-pizza'))
  it('читает карту, а при отсутствии / ошибке отдаёт пустую', async () => {
    expect(await loadDialogVoice(d, async () => ({ hi: { url: 'u' } }))).toEqual({ hi: { url: 'u' } })
    expect(await loadDialogVoice(d, async () => null)).toEqual({})
    expect(await loadDialogVoice(d, async () => 'мусор')).toEqual({})
    expect(await loadDialogVoice(d, async () => { throw new Error('rls') })).toEqual({})
  })
  it('пишет карту под своим ключом', async () => {
    const save = vi.fn(async () => {})
    await saveDialogVoice(d, { a: 1 }, save)
    expect(save).toHaveBeenCalledWith('pit_dialog_voice_mikafe-pizza', { a: 1 })
  })
  it('корзина: свой ключ, дописывается без повторов', async () => {
    expect(trashKeyOf(d)).toBe('pit_dialog_voice_old_mikafe-pizza')
    expect(await loadVoiceTrash(d, async () => 'мусор')).toEqual([])
    const save = vi.fn(async () => {})
    const next = await addToVoiceTrash(d, ['b', 'c', 'c', ''], { get: async () => ['a', 'b'], save })
    expect(next).toEqual(['a', 'b', 'c'])
    expect(save).toHaveBeenCalledWith('pit_dialog_voice_old_mikafe-pizza', ['a', 'b', 'c'])
    save.mockClear()
    await addToVoiceTrash(d, ['a'], { get: async () => ['a'], save })
    expect(save).not.toHaveBeenCalled()
  })
})
