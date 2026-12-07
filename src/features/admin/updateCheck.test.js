import { describe, it, expect } from 'vitest'
import { decideForced, checkNetVersion } from './updateCheck.js'

const ok = v => async () => ({ ok: true, json: async () => ({ v }) })

describe('updateCheck', () => {
  it('решает по версии', () => {
    expect(decideForced({ netVersion: '1.0.2', appVersion: '1.0.1' })).toBe('update')
    expect(decideForced({ netVersion: '1.0.1', appVersion: '1.0.1' })).toBe('none')
    expect(decideForced({ netVersion: undefined, appVersion: '1.0.1' })).toBe('error')
  })
  it('спрашивает сервер', async () => {
    expect((await checkNetVersion('1', ok('2'))).state).toBe('update')
    expect((await checkNetVersion('1', ok('1'))).state).toBe('none')
    expect((await checkNetVersion('1', async () => ({ ok: false, status: 404 }))).state).toBe('error')
    expect((await checkNetVersion('1', async () => { throw new Error('x') })).reason).toBe('нет сети')
  })
})
