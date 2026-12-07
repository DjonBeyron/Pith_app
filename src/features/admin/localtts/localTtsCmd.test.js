import { describe, it, expect } from 'vitest'
import { runCmd, CMD } from './localTtsCmd.js'

describe('кнопки сервера озвучки на ПК', () => {
  it('каждая команда уходит пускателю с выбранной моделью и даёт отклик', async () => {
    for (const name of Object.keys(CMD)) {
      const sent = []; const msgs = []
      expect(await runCmd(name, '0.6B', { send: async (...a) => { sent.push(a) }, onMsg: m => msgs.push(m) })).toBe(true)
      expect(sent, name).toEqual([[name, '0.6B']])
      expect(msgs[0]).toMatch(/отправлена/); expect(msgs.at(-1)).toBe('')
    }
  })
  it('сбой — текст ошибки человеку', async () => {
    const msgs = []
    expect(await runCmd('start', '1.7B', { send: async () => { throw new Error('сначала установите') }, onMsg: m => msgs.push(m) })).toBe(false)
    expect(msgs.at(-1)).toBe('Не получилось: сначала установите')
  })
})
