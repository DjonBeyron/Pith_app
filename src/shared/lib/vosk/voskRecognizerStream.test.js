import { describe, it, expect, vi } from 'vitest'
import { createVoskRecognizer } from './voskRecognizer.js'
import { createSayRecognizer } from '../speech/sayRecognizer.js'
import { readSayData } from '../speech/sayPhraseData.js'

// Готовый поток микрофона (финал-диалог: поток игры без эхоподавления, dialogSound.js) доходит до движка Vosk; без него всё как раньше
const data = readSayData({ phrase: 'a coffee please', keywords: 'coffee' })
const make = over => {
  const listen = vi.fn(() => new Promise(() => {}))
  const rec = createVoskRecognizer({ runtime: { getModel: () => ({ id: 'm' }) }, listen, getSession: () => 'play-and-record', ...over })
  rec.start({ reference: data.phrase, lang: 'en-US', data })
  return listen.mock.calls[0][3]
}

describe('voskRecognizer: готовый поток и усиление', () => {
  it('поток и усиление отдаются движку', () => {
    expect(make({ getStream: () => 'STREAM', getGain: () => 2 })).toMatchObject({ stream: 'STREAM', gain: 2 })
  })
  it('потока нет — ни stream, ни gain (движок откроет свой микрофон, как раньше)', () => {
    const opts = make({ getStream: () => null, getGain: () => 2 })
    expect('stream' in opts).toBe(false); expect('gain' in opts).toBe(false)
    const plain = make({})
    expect('stream' in plain).toBe(false)
  })
  it('усиление ×1 не включает цепочку усиления', () => {
    expect('gain' in make({ getStream: () => 'STREAM', getGain: () => 1 })).toBe(false)
  })
})

describe('sayRecognizer: mic', () => {
  const base = pick => {
    const system = { start: vi.fn(), stop: vi.fn(), reset: vi.fn(), isAudioActive: () => false }
    const vosk = { start: vi.fn(), stop: vi.fn(), reset: vi.fn(), isAudioActive: () => false, warm: vi.fn() }
    let got = null
    const mic = { getStream: () => 'STREAM', getGain: () => 2, release: vi.fn() }
    const rec = createSayRecognizer({
      createSystem: () => system, onView: () => {}, mic, createVosk: o => { got = o; return vosk },
      runtime: { snapshot: () => ({}), markBroken: () => {} }, record: () => {}, attempts: { view: () => {}, begin: () => {}, userStop: () => {} }, log: () => {},
    })
    rec.start({ reference: 'hi', lang: 'en-US', data, pick: { engine: pick, reason: 'тест' } })
    return { system, vosk, mic, got }
  }
  it('Vosk получает поток и усиление, поток не закрывается', () => {
    const t = base('vosk')
    expect(t.got.getStream()).toBe('STREAM'); expect(t.got.getGain()).toBe(2)
    expect(t.vosk.start).toHaveBeenCalled(); expect(t.mic.release).not.toHaveBeenCalled()
  })
  it('системное распознавание: поток игры сначала закрывается', () => {
    const t = base('system')
    expect(t.mic.release).toHaveBeenCalledTimes(1); expect(t.system.start).toHaveBeenCalled()
  })
})
