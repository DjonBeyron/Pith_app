import { describe, it, expect, afterEach } from 'vitest'
import { joinKeyOf, joinPcm, encodeWav, joinedLine, prepareCircleJoin, joinSrcOf, circleJoinOf, releaseCircleJoins, JOIN_GAP_MS } from './circleJoin.js'
import { pitCircleData } from './pitScene.js'
import { resolveSceneNode } from '../../scene/v2/sceneNode.js'
import { voiceEnvOf } from '../../../shared/lib/voiceEnv.js'

const U = n => `https://pub-stand.r2.dev/${n}.mp3`
const lines = [
  { text: 'привет', audio: U('a'), duration: 1, words: [{ word: 'привет', start: 0.1, end: 0.8 }] },
  { text: 'как дела', audio: U('b'), duration: 0.5, mouth: [{ word: 'как', start: 0, end: 0.2 }, { word: 'дела', start: 0.2, end: 0.9 }] },
  { text: 'пока', audio: U('c'), duration: 0.25 },
]
const tone = (sec, rate) => Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => Math.sin(i / 5) * 0.5)
// Подделка OfflineAudioContext: «декодирует» в тон длиной, записанной первым байтом (десятые секунды), на частоте контекста
class Ctx { constructor(_c, _n, rate) { this.rate = rate } decodeAudioData(buf) { const d = tone(new Uint8Array(buf)[0] / 10, this.rate); return Promise.resolve({ numberOfChannels: 1, length: d.length, getChannelData: () => d }) } }
const deps = (over = {}) => { const out = []; return { out, Ctx, cache: { resolve: () => null }, load: async u => Uint8Array.of(u.includes('/a') ? 10 : u.includes('/b') ? 5 : 3).buffer, makeUrl: () => 'blob:join', log: (k, d) => out.push(`${k} ${d}`), now: () => 0, rest: async () => {}, ...over } }

describe('склейка реплик кружка в один файл', () => {
  afterEach(() => releaseCircleJoins())

  it('ключ: только когда реплик несколько и у всех есть файл; это адрес на домене проекта', () => {
    expect(joinKeyOf([lines[0]])).toBe(null)
    expect(joinKeyOf([lines[0], { text: 'без файла' }])).toBe(null)
    expect(joinKeyOf(lines)).toMatch(/^https:\/\/pub-stand\.r2\.dev\/a\.mp3#join-3-/)
    expect(joinKeyOf(lines)).not.toBe(joinKeyOf([lines[1], lines[0], lines[2]]))
  })

  it('сэмплы идут подряд с паузой между репликами; длина — по числу сэмплов', () => {
    const j = joinPcm([tone(1, 1000), tone(0.5, 1000), tone(0.25, 1000)], 1000)
    expect(j.pcm.length).toBe(1000 + 500 + 250 + 2 * JOIN_GAP_MS)
    expect(j.offsets).toEqual([0, 1.18, 1.86])
    expect(j.durationMs).toBe(1750 + 2 * JOIN_GAP_MS)
    expect([...j.pcm.slice(1000, 1180)].every(x => x === 0)).toBe(true) // пауза — тишина
    expect(j.pcm[1185]).toBe(tone(0.5, 1000)[5])
  })

  it('WAV: заголовок, 16 бит моно, срез перегруза', () => {
    const v = new DataView(encodeWav(Float32Array.of(0, 0.5, 2, -2), 24000))
    expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe('RIFF')
    expect(v.getUint32(24, true)).toBe(24000); expect(v.getUint16(22, true)).toBe(1); expect(v.getUint16(34, true)).toBe(16); expect(v.getUint32(40, true)).toBe(8)
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([0, 16384, 32767, -32768])
  })

  it('одна реплика: слова всех реплик сдвинуты на начало своей реплики и не выходят за её файл', () => {
    const l = joinedLine(lines, { offsets: [0, 1.18, 1.86], lengths: [1, 0.5, 0.25], durationMs: 2110 }, 'k')
    expect(l).toMatchObject({ text: 'привет как дела пока', audio: 'k', duration: 2.11 })
    expect(l.words).toEqual([{ word: 'привет', start: 0.1, end: 0.8 }, { word: 'как', start: 1.18, end: 1.38 }, { word: 'дела', start: 1.38, end: 1.68 }])
  })

  it('склейка целиком: один файл, сцена из одной реплики проходит проверку, огибающая рта посчитана', async () => {
    const d = deps()
    const r = await prepareCircleJoin(lines, null, d)
    expect(r.durationMs).toBe(1800 + 2 * JOIN_GAP_MS); expect(r.rate).toBe(24000); expect(r.bytes).toBe(44 + Math.round(2.16 * 24000) * 2)
    expect(joinSrcOf(r.key)).toBe('blob:join'); expect(circleJoinOf(r.key)).toBe(r)
    expect(voiceEnvOf(r.key)?.levels.length).toBeGreaterThan(50)
    expect(d.out[0]).toMatch(/^circ склейка: 3 реплик → один файл, длина 2160 мс, размер 101 КБ/)
    const scene = resolveSceneNode(pitCircleData([r.line]), { fill: false, minLines: 1 }).scene
    expect(scene.timeline.length).toBe(1)
    expect(scene.timeline[0]).toMatchObject({ audioUrl: r.key, audioMeta: { durationMs: 2160 } })
    expect(await prepareCircleJoin(lines, null, deps({ load: () => { throw new Error('второй раз не качаем') } }))).toBe(r)
    releaseCircleJoins()
    expect(joinSrcOf(r.key)).toBe(null); expect(voiceEnvOf(r.key)).toBe(null)
  })

  it('не вышло — null и строка в журнале: кружок играет по отдельным файлам', async () => {
    const bad = deps({ Ctx: class { decodeAudioData() { return Promise.reject(new Error('EncodingError')) } } })
    expect(await prepareCircleJoin(lines, null, bad)).toBe(null)
    expect(bad.out[0]).toBe('circ склейка не удалась: EncodingError → играем по отдельным файлам')
    releaseCircleJoins()
    const none = deps({ Ctx: undefined })
    expect(await prepareCircleJoin(lines, null, none)).toBe(null)
    expect(none.out[0]).toContain('нет OfflineAudioContext')
    expect(await prepareCircleJoin([lines[0]], null, none)).toBe(null)
  })
})
