import { describe, it, expect } from 'vitest'
import { clockRingFits } from './sceneClockRingFit.js'

const line = (over = {}) => ({ who: 'a', text: 'привет', audioUrl: 'https://pub-stand.r2.dev/a.mp3', audioMeta: { hash: '0'.repeat(64), durationMs: 1200 }, ...over })
const scene = (over = {}) => ({ timeline: [line(), line({ audioMeta: undefined, wordTimings: [{ start: 0, end: 0.9 }] })], options: {}, ...over })

describe('кольцо по часам звука в кружках уроков: кому подходит', () => {
  it('у каждой реплики свой файл известной длины — подходит', () => {
    expect(clockRingFits(scene())).toBe(true)
  })
  it('реплика без файла или без длины, реплика из частей — прежнее кольцо', () => {
    expect(clockRingFits(scene({ timeline: [line(), { who: 'a', text: 'без файла' }] }))).toBe(false)
    expect(clockRingFits(scene({ timeline: [line(), line({ audioMeta: undefined })] }))).toBe(false)
    expect(clockRingFits(scene({ timeline: [line(), line({ segments: [{ text: 'часть' }] })] }))).toBe(false)
    expect(clockRingFits({ timeline: [] })).toBe(false)
  })
  it('зацикленная сцена, сцена с заданием и озвучка перевода — прежнее кольцо', () => {
    expect(clockRingFits(scene({ options: { loop: true } }))).toBe(false)
    expect(clockRingFits(scene({ task: { kind: 'repeat', line: 0 } }))).toBe(false)
    expect(clockRingFits(scene({ options: { voice: { original: true, translation: true } } }))).toBe(false)
    expect(clockRingFits(scene(), { original: true, translation: true })).toBe(false)
    expect(clockRingFits(scene({ options: { voice: { original: true, translation: true } } }), { original: true, translation: false })).toBe(true)
  })
})
