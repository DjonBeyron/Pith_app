import { describe, it, expect } from 'vitest'
import { installToFolder, readFolderLogs, canPickFolder } from './pcFolder.js'

const fakeDir = (store = {}, perm = 'granted') => ({
  name: 'pithy-tts', store,
  getFileHandle: async (name, o) => { if (!(name in store) && !o?.create) throw new Error('нет'); return { createWritable: async () => ({ write: async t => { store[name] = t }, close: async () => {} }), getFile: async () => ({ text: async () => store[name] }) } },
  queryPermission: async () => perm, requestPermission: async () => 'granted',
})

describe('установка программы озвучки в выбранную папку', () => {
  it('пишет все файлы, считает шаги и запоминает папку', async () => {
    const dir = fakeDir(); const steps = []; let kept = null
    const r = await installToFolder({ 'install.bat': 'a', 'launcher.py': 'b' }, { pick: async () => dir, onStep: (d, t) => steps.push([d, t]), keep: async d => { kept = d } })
    expect(r).toEqual({ name: 'pithy-tts', count: 2 }); expect(dir.store).toEqual({ 'install.bat': 'a', 'launcher.py': 'b' })
    expect(steps).toEqual([[0, 2], [1, 2], [2, 2]]); expect(kept).toBe(dir)
  })
  it('закрыл окно выбора — null без ошибки; файл не записался — понятная ошибка', async () => {
    expect(await installToFolder({ a: '1' }, { pick: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) } })).toBeNull()
    const bad = { ...fakeDir(), getFileHandle: async () => { throw new Error('запрещено') } }
    await expect(installToFolder({ 'a.py': '1' }, { pick: async () => bad, keep: async () => {} })).rejects.toThrow('a.py')
  })
  it('журналы: хвост имеющихся; без папки или без разрешения — пусто', async () => {
    const dir = fakeDir({ 'install.log': '1\n2\n3' })
    expect(await readFolderLogs({ folder: async () => dir, tail: 2 })).toEqual([{ name: 'install.log', text: '2\n3' }])
    expect(await readFolderLogs({ folder: async () => null })).toEqual([])
    expect(await readFolderLogs({ folder: async () => fakeDir({ 'install.log': 'x' }, 'prompt'), ask: false })).toEqual([])
    expect(canPickFolder({})).toBe(false)
  })
})
