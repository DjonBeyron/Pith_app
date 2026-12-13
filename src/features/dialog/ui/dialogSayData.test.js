import { describe, it, expect } from 'vitest'
import { dialogSayData, DIALOG_AUTOSTOP_MS, DIALOG_FULL_MS, DIALOG_SILENCE_MS, DIALOG_MAX_MS } from './dialogSayData.js'
import { autoStopDue } from '../../../shared/lib/vosk/voskTiming.js'
import { SAY_MAX_MS, SAY_SILENCE_MS } from '../../../shared/lib/vosk/voskRecognizer.js'

const turn = { say: 'I would like a pizza' }
const d = () => dialogSayData(turn)

describe('dialogSayData — паузы остановки записи в кафе (просьба владельца 2026-12-13)', () => {
  it('паузы больше прежних (1300 / 450 мс); тишина «не заговорили» больше 8 с; потолок больше 20 с', () => {
    expect(DIALOG_AUTOSTOP_MS).toBe(2500); expect(DIALOG_FULL_MS).toBe(800)
    expect(DIALOG_SILENCE_MS).toBe(15000); expect(DIALOG_SILENCE_MS).toBeGreaterThan(SAY_SILENCE_MS)
    expect(DIALOG_MAX_MS).toBe(90000); expect(DIALOG_MAX_MS).toBeGreaterThan(SAY_MAX_MS)
    expect(DIALOG_FULL_MS).toBeLessThan(DIALOG_AUTOSTOP_MS) // иначе «целиком» не работает (autoStopDue)
    const x = d()
    expect(x).toMatchObject({ autoStopMs: 2500, completeMs: 800, silenceMs: 15000, maxMs: 90000 })
  })

  it('говорящего потолок 20 с не обрывает: на 30 и 60 секундах речи со свежим текстом стоп не просят', () => {
    const { autoStopMs, completeMs, maxMs } = d()
    for (const now of [30000, 60000]) {
      expect(autoStopDue({ now, startedAt: 0, lastChangeAt: now - 300, text: 'i would like', autoStopMs, completeMs, maxMs, lastVoiceAt: now - 100 })).toBeNull()
    }
    expect(autoStopDue({ now: 90000, startedAt: 0, lastChangeAt: 89900, text: 'i would', autoStopMs, completeMs, maxMs })).toBe('max') // запасной потолок
  })

  it('пауза подумать 1,3–2,4 с не обрывает; 2,5 с без голоса — авто-стоп; фраза целиком — через 0,8 с', () => {
    const { autoStopMs, completeMs, maxMs } = d()
    const base = { startedAt: 0, text: 'i would like', autoStopMs, completeMs, maxMs, lastVoiceAt: null }
    expect(autoStopDue({ ...base, now: 5000, lastChangeAt: 5000 - 2400 })).toBeNull()
    expect(autoStopDue({ ...base, now: 5000, lastChangeAt: 5000 - 2500 })).toBe('auto')
    expect(autoStopDue({ ...base, now: 5000, lastChangeAt: 5000 - 700, complete: true })).toBeNull()
    expect(autoStopDue({ ...base, now: 5000, lastChangeAt: 5000 - 800, complete: true })).toBe('full')
  })

  it('без новых параметров (другие модули) поведение прежнее: потолок 20 с обрывает', () => {
    expect(autoStopDue({ now: 20000, startedAt: 0, lastChangeAt: 19900, text: 'a', autoStopMs: 2500, maxMs: SAY_MAX_MS })).toBe('max')
  })
})
