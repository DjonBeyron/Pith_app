import { describe, it, expect } from 'vitest'
import { traceOf, LOUD_RMS } from './voskTrace.js'

describe('voskTrace: путь звука захода для журнала', () => {
  it('журнал не просили — обработчиков нет', () => { expect(traceOf(null)).toBe(null); expect(traceOf(undefined)).toBe(null) })
  it('первый кусок звука и первый громкий — по одному разу; черновик — только когда сырой текст сменился; у каждой записи мс от старта', () => {
    const out = []; let t = 0
    const tr = traceOf((kind, info) => out.push([kind, info]), () => t)
    tr.ready({ micMs: 3 }); t = 64; tr.level(0.0003); tr.level(0.0004); t = 1700; tr.level(LOUD_RMS * 5); tr.level(0.2)
    tr.gate(true, 0.05); t = 2100; tr.gate(false, 0.0003)
    tr.partial('[unk]'); tr.partial('[unk]'); t = 2300; tr.partial('hi'); tr.skip('[unk]')
    expect(out.map(x => x[0])).toEqual(['mic', 'audio', 'voice', 'gate', 'gate', 'partial', 'partial', 'skip'])
    expect(out[1][1]).toEqual({ ms: 64, rms: 0.0003 }); expect(out[2][1]).toEqual({ ms: 1700, rms: 0.05 })
    expect(out[6][1]).toEqual({ ms: 2300, text: 'hi' })
  })
  it('итог: сырой текст, что прошло фильтр, чем остановились, слова с уверенностью', () => {
    const out = []
    traceOf((k, i) => out.push([k, i])).result('hi [unk]', { stopBy: 'endpoint', firstPartialMs: 2300, gatedMs: 1400, voiceMs: 300, gatedVoiceMs: 0, agcMax: 1, words: [{ word: 'hi', conf: 0.987 }, { word: '[unk]', conf: 1 }] }, 'hi')
    expect(out[0]).toEqual(['result', expect.objectContaining({ text: 'hi [unk]', kept: 'hi', by: 'endpoint', firstPartialMs: 2300, gatedMs: 1400, voiceMs: 300, lostVoiceMs: 0, words: 'hi:0.99 [unk]:1' })])
  })
  it('сбой журнала распознаванию не мешает', () => { expect(() => traceOf(() => { throw new Error('x') }).level(0.5)).not.toThrow() })
})
