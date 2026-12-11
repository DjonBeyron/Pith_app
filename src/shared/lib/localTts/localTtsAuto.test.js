import { describe, it, expect } from 'vitest'
import { nextAuto, mossStale } from './localTtsAuto.js'

describe('«дальше само» после установки программы на ПК', () => {
  const moss = (o = {}) => ({ moss: { home: '', suggest: 'D:\\tts\\moss', installed: false, server: 'off', job: null, training: false, ...o } })
  it('MOSS: пускатель ответил → установить в предложенную папку → после установки запустить → план снят', () => {
    const a = nextAuto({ eng: 'moss', stage: 'install' }, moss())
    expect(a).toEqual({ cmd: 'install', plan: { eng: 'moss', stage: 'start' }, home: 'D:\\tts\\moss' })
    expect(nextAuto(a.plan, moss({ job: { state: 'run' } })).cmd).toBeNull()
    expect(nextAuto(a.plan, moss({ installed: true, job: { state: 'done' } }))).toEqual({ cmd: 'start', plan: null })
  })
  it('Квин: то же по своему состоянию; уже установлено — сразу запуск', () => {
    expect(nextAuto({ eng: 'qwen', stage: 'install' }, { installed: false, server: 'off', job: null }).cmd).toBe('install')
    const b = nextAuto({ eng: 'qwen', stage: 'install' }, { installed: true, server: 'off', job: null })
    expect(b).toEqual({ cmd: null, plan: { eng: 'qwen', stage: 'start' } }); expect(nextAuto(b.plan, { installed: true, server: 'off', job: null }).cmd).toBe('start')
  })
  it('установка упала — план снимается, повторов нет; нет связи / плана — ничего', () => {
    expect(nextAuto({ eng: 'moss', stage: 'start' }, moss({ job: { state: 'fail' } }))).toEqual({ cmd: null, plan: null })
    expect(nextAuto(null, moss()).cmd).toBeNull(); expect(nextAuto({ eng: 'moss', stage: 'install' }, null).cmd).toBeNull()
  })
  it('устаревшая установка MOSS повторяется сама, но не во время работы и не после сбоя', () => {
    expect(mossStale(moss({ stale: true, home: 'D:\\m' }))).toBe(true)
    expect(mossStale(moss({ stale: true, home: 'D:\\m', job: { state: 'fail' } }))).toBe(false)
    expect(mossStale(moss({ stale: false, home: 'D:\\m' }))).toBe(false)
  })
})
