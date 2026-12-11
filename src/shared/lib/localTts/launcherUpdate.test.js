import { describe, it, expect, vi } from 'vitest'
import { updateLauncher, UPDATE_STEPS } from './launcherUpdate.js'

describe('обновление программы озвучки из вкладки', () => {
  const load = async () => ({ files: { 'launcher.py': 'x', 'server.py': 'y' }, version: 13 })
  it('шлёт файлы, ждёт новую версию, шаги идут по порядку', async () => {
    const send = vi.fn(async () => ({})); const steps = []
    const answers = [Promise.reject(new Error('нет связи')), Promise.resolve({ launcher: 12 }), Promise.resolve({ launcher: 13 })]
    const st = await updateLauncher({ load, send, status: () => answers.shift(), onStep: (d, t) => steps.push([d, t]), wait: async () => {} })
    expect(send).toHaveBeenCalledWith({ 'launcher.py': 'x', 'server.py': 'y' })
    expect(st.launcher).toBe(13)
    expect(steps).toEqual([[0, UPDATE_STEPS], [1, UPDATE_STEPS], [2, UPDATE_STEPS], [UPDATE_STEPS, UPDATE_STEPS]])
  })
  it('отказ пускателя (новая версия не запускается) — ошибка с его текстом, перезапуска не ждём', async () => {
    const status = vi.fn()
    await expect(updateLauncher({ load, send: async () => { throw new Error('новая версия не запускается') }, status, wait: async () => {} })).rejects.toThrow('не запускается')
    expect(status).not.toHaveBeenCalled()
  })
  it('новая версия так и не ответила — понятная ошибка', async () => {
    await expect(updateLauncher({ load, send: async () => ({}), status: async () => ({ launcher: 12 }), wait: async () => {}, tries: 3 })).rejects.toThrow('не ответила')
  })
})
