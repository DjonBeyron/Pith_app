import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { startListening } from './voskEngine.js'
import { cleanPartial } from './voskResult.js'
import { GATE_KEEP_MS } from './voskGate.js'

// Одиночное короткое слово («Hi», журнал владельца 2026-12-23): после голоса затвор отдавал декодеру ≈ 0,3 с тишины — слово оставалось в Vosk без черновика до следующего звука.
// opts.firstTailMs: пока голос был, а черновик пуст, тишина идёт в декодер дольше. Подставной распознаватель считает, сколько кусков до него дошло.
const CH = 43
const amp = v => new Float32Array(8).fill(v)

function rig(extra = {}) {
  const handlers = {}, fed = []
  const rec = { on: (n, f) => { handlers[n] = f }, setWords: vi.fn(), remove: vi.fn(), acceptWaveform: vi.fn(() => fed.push(1)), acceptWaveformFloat: vi.fn(d => { if (d.length === 8) fed.push(1) }), retrieveFinalResult: vi.fn() }
  const proc = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null }
  class Ctx { constructor() { this.sampleRate = 48000; this.destination = {}; this.close = vi.fn(async () => {}) } createScriptProcessor() { return proc } createMediaStreamSource() { return { connect: vi.fn(), disconnect: vi.fn() } } }
  vi.stubGlobal('window', { AudioContext: Ctx })
  const cb = { onPartial: vi.fn(), onResult: vi.fn(), onError: vi.fn() }
  const onSkip = vi.fn()
  const push = list => { for (const v of list) { vi.advanceTimersByTime(CH); proc.onaudioprocess({ inputBuffer: { duration: CH / 1000, getChannelData: () => amp(v) } }) } }
  const start = () => startListening({ KaldiRecognizer: function () { return rec } }, '["hi","[unk]"]', cb, { autoStopMs: 0, stream: { getTracks: () => [] }, gate: true, cleanPartial, isComplete: t => t === 'hi', onSkip, ...extra })
  const hi = () => { push(Array(40).fill(0.0003)); push([0.05, 0.08, 0.06, 0.04, 0.03, 0.02, 0.01]); return fed.length } // 1,7 с фона (затвор закрылся) + «Hi» 0,3 с → сколько кусков отдано к концу слова
  return { fed, cb, handlers, push, start, hi, onSkip, rec }
}

describe('Vosk: одиночное слово не застревает за затвором тишины (firstTailMs)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('как было (без firstTailMs): после «Hi» декодер получает только хвост GATE_KEEP_MS — дальше тишина не идёт, слово ждёт следующего звука', async () => {
    const h = rig(); await h.start()
    const word = h.hi()
    h.push(Array(40).fill(0.0003))
    const tail = (h.fed.length - word) * CH
    expect(tail).toBeGreaterThanOrEqual(GATE_KEEP_MS); expect(tail).toBeLessThan(GATE_KEEP_MS + CH + 1)
  })
  it('с firstTailMs 900: голос был, черновика нет — тишина идёт в декодер ≈ 0,9 с (правилу «фраза договорена» 0,5 с хватает), потом затвор закрывается', async () => {
    const h = rig({ firstTailMs: 900 }); await h.start()
    const word = h.hi()
    h.push(Array(40).fill(0.0003))
    const tail = (h.fed.length - word) * CH
    expect(tail).toBeGreaterThanOrEqual(900); expect(tail).toBeLessThan(1000) // меньше 1 с: второе правило конца речи Vosk не задето
  })
  it('до голоса хвост обычный: тишина в начале записи длиннее GATE_KEEP_MS в декодер не идёт', async () => {
    const h = rig({ firstTailMs: 900 }); await h.start()
    h.push(Array(40).fill(0.0003))
    expect(h.fed.length * CH).toBeLessThan(GATE_KEEP_MS + CH + 1)
  })
  it('черновик появился (неполная фраза) — хвост снова короткий: пауза посреди фразы не доводит декодер до конца речи', async () => {
    const h = rig({ firstTailMs: 900, isComplete: () => false }); await h.start()
    const word = h.hi()
    h.push(Array(3).fill(0.0003))
    h.handlers.partialresult({ result: { partial: 'hi' } })
    h.push(Array(40).fill(0.0003))
    expect((h.fed.length - word) * CH).toBeLessThan(GATE_KEEP_MS + CH + 1)
  })
  it('черновик из одного [unk] текстом не считается — длинный хвост остаётся; итог эндпойнтера «[unk]» запись не закрывает (onSkip), настоящий итог — закрывает', async () => {
    const h = rig({ firstTailMs: 900 }); await h.start()
    h.hi()
    h.handlers.partialresult({ result: { partial: '[unk]' } })
    h.handlers.result({ result: { text: '[unk]', result: [{ word: '[unk]', conf: 1 }] } })
    expect(h.onSkip).toHaveBeenCalledWith('[unk]'); expect(h.cb.onResult).not.toHaveBeenCalled(); expect(h.rec.remove).not.toHaveBeenCalled()
    h.handlers.result({ result: { text: 'hi', result: [{ word: 'hi', conf: 1 }] } })
    expect(h.cb.onResult.mock.calls[0][0]).toBe('hi'); expect(h.cb.onResult.mock.calls[0][1].stopBy).toBe('endpoint')
  })
  it('без firstTailMs итог «[unk]» закрывает запись, как раньше', async () => {
    const h = rig(); await h.start()
    h.hi()
    h.handlers.result({ result: { text: '[unk]', result: [] } })
    expect(h.cb.onResult).toHaveBeenCalledTimes(1); expect(h.onSkip).not.toHaveBeenCalled()
  })
})
