import { describe, it, expect, vi } from 'vitest'
import { pitchOf } from './pitchTrack.js'
import { checkTake, soundSpan, CHECK } from './takeCheck.js'
import { bestTake, pitVoice, readRef, pushRef, readTakes, writeTakes, DEFAULT_TAKES, DEFAULT_STABILITY } from './voiceTakes.js'

const RATE = 16000
/** Синтетическая «речь»: тон hz(t) с обертонами, тишина head и tail по краям */
function tone({ sec = 1.2, hz = () => 160, head = 0.1, tail = 0.15, amp = 0.3 }) {
  const n = Math.round((head + sec + tail) * RATE), out = new Float32Array(n)
  let ph = 0
  for (let i = Math.round(head * RATE); i < Math.round((head + sec) * RATE); i++) {
    const t = (i / RATE - head) / sec
    ph += (2 * Math.PI * hz(t)) / RATE
    out[i] = amp * (Math.sin(ph) + 0.4 * Math.sin(2 * ph) + 0.2 * Math.sin(3 * ph)) / 1.6
  }
  return out
}
const words = (head, sec) => [{ w: 'привет', t: head, e: head + sec / 2 }, { w: 'друг', t: head + sec / 2, e: head + sec }]
const TEXT = 'Привет мой дорогой друг' // 20 букв: 1,2 с → 0,06 с на букву
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }

describe('высота голоса', () => {
  it('ровный тон: высота найдена, конец на уровне обычной', () => {
    const p = pitchOf(tone({ hz: () => 160 }), RATE)
    expect(Math.abs(p.medianHz - 160)).toBeLessThan(5)
    expect(p.endRatio).toBeGreaterThan(0.95); expect(p.endRatio).toBeLessThan(1.05)
  })
  it('конец опускается — меньше 1, поднимается — больше 1; тишина — высоты нет', () => {
    expect(pitchOf(tone({ hz: t => (t > 0.7 ? 125 : 165) }), RATE).endRatio).toBeLessThan(0.9)
    expect(pitchOf(tone({ hz: t => (t > 0.7 ? 215 : 165) }), RATE).endRatio).toBeGreaterThan(1.15)
    expect(pitchOf(new Float32Array(RATE), RATE).medianHz).toBe(0)
  })
})

describe('проверка дубля', () => {
  const good = () => ({ samples: tone({ hz: t => (t > 0.75 ? 140 : 160) }), rate: RATE, text: TEXT, wordTimings: words(0.1, 1.2) })
  it('хороший дубль проходит', () => {
    const r = checkTake(good())
    expect(r.ok).toBe(true); expect(r.problems).toEqual([])
    expect(r.metrics.pace).toBeCloseTo(0.06, 2)
  })
  it('конец утверждения вверх — проблема; у вопроса — нет', () => {
    const up = { ...good(), samples: tone({ hz: t => (t > 0.7 ? 215 : 165) }) }
    expect(checkTake(up).problems).toContain('конец фразы идёт вверх, как у вопроса')
    expect(checkTake({ ...up, text: 'Привет мой дорогой друг?' }).problems).toEqual([])
  })
  it('лишний звук после последнего слова — грубая проблема', () => {
    const r = checkTake({ ...good(), wordTimings: words(0.1, 0.6) }) // разметка говорит, что слова кончились на 0,7 с, а голос звучит до 1,3 с
    expect(r.ok).toBe(false); expect(r.problems).toContain('лишний звук после последнего слова')
  })
  it('с эталоном: быстрее обычного, голос выше обычного', () => {
    const ref = { medianHz: 160, pace: 0.06 }
    expect(checkTake({ ...good(), ref }).ok).toBe(true)
    const fast = checkTake({ samples: tone({ sec: 0.7 }), rate: RATE, text: TEXT, wordTimings: words(0.1, 0.7), ref })
    expect(fast.ok).toBe(false); expect(fast.problems).toContain('сказано заметно быстрее обычного')
    expect(checkTake({ ...good(), samples: tone({ hz: () => 200 }), ref }).problems).toContain('голос заметно выше обычного')
  })
  it('пафосная манера (Мия): подъём в конце и другая высота — не проблема; края и темп проверяются как у всех', () => {
    const up = { ...good(), samples: tone({ hz: t => (t > 0.7 ? 230 : 190) }), ref: { medianHz: 160, pace: 0.06 }, expressive: true }
    expect(checkTake(up).problems).toEqual([])
    expect(checkTake({ ...up, wordTimings: words(0.1, 0.6) }).ok).toBe(false)
  })
  it('короткая реплика: темп не проверяется (на букву она всегда медленнее)', () => {
    const r = checkTake({ samples: tone({ sec: 0.7 }), rate: RATE, text: 'Мимо', wordTimings: [{ w: 'мимо', t: 0.1, e: 0.8 }], ref: { medianHz: 160, pace: 0.06 } })
    expect(r.ok).toBe(true); expect(r.metrics.short).toBe(true)
  })
  it('тишина, перегруз, длинный хвост', () => {
    expect(checkTake({ samples: new Float32Array(RATE), rate: RATE, text: TEXT }).ok).toBe(false)
    expect(checkTake({ ...good(), samples: tone({ amp: 1.6 }).map(v => Math.max(-1, Math.min(1, v))) }).problems).toContain('перегруз: звук упирается в потолок')
    expect(checkTake({ samples: tone({ tail: CHECK.tailMaxSec + 0.3 }), rate: RATE, text: TEXT, wordTimings: words(0.1, 1.2) }).problems).toContain('длинная тишина в конце')
    expect(soundSpan(tone({ head: 0.2 }), RATE).from).toBeCloseTo(0.2, 1)
  })
})

describe('дубли', () => {
  const file = name => ({ name })
  it('делает столько дублей, сколько задано, с разными зёрнами и пресетом; берёт лучший', async () => {
    const speak = vi.fn(async (say, voice) => ({ file: file(`t${voice.seed}`), wordTimings: words(0.1, 1.2) }))
    const takes = [tone({ hz: t => (t > 0.7 ? 215 : 165) }), tone({ hz: t => (t > 0.75 ? 140 : 160) }), tone({ hz: t => (t > 0.7 ? 200 : 165) })]
    let i = 0
    const r = await bestTake({ say: 'Привет, мой дорогой друг.', text: TEXT, voice: pitVoice(store()), takes: 3, speak, decode: async () => ({ samples: takes[i++], rate: RATE }), store: store(), able: true })
    expect(speak).toHaveBeenCalledTimes(3)
    expect(new Set(speak.mock.calls.map(c => c[1].seed)).size).toBe(3)
    expect(speak.mock.calls[0][1].voiceSettings).toEqual({ stability: DEFAULT_STABILITY, similarity_boost: 0.75, style: 0, use_speaker_boost: true })
    expect(r.qc).toMatchObject({ takes: 3, picked: 2, ok: true, problems: [], checked: true })
    expect(r.file).toBe((await speak.mock.results[1].value).file)
  })
  it('проблемы у всех дублей — сохраняется наименее плохой, проблемы видны; упавший дубль пропускается', async () => {
    let n = 0
    const speak = vi.fn(async () => { if (n++ === 0) throw new Error('сеть'); return { file: file('x'), wordTimings: words(0.1, 1.2) } })
    const r = await bestTake({ say: TEXT, takes: 2, speak, decode: async () => ({ samples: tone({ hz: t => (t > 0.7 ? 215 : 165) }), rate: RATE }), store: store(), able: true })
    expect(r.qc.takes).toBe(1); expect(r.qc.problems.length).toBeGreaterThan(0)
    await expect(bestTake({ say: TEXT, takes: 2, speak: async () => { throw new Error('нет прав') }, store: store(), able: true })).rejects.toThrow('нет прав')
  })
  it('звук разобрать нечем — один дубль без проверки', async () => {
    const speak = vi.fn(async () => ({ file: file('x'), wordTimings: [] }))
    const r = await bestTake({ say: TEXT, takes: 5, speak, store: store(), able: false })
    expect(speak).toHaveBeenCalledTimes(1); expect(r.qc).toMatchObject({ checked: false, ok: true })
  })
  it('эталон копится из принятых дублей (от трёх), настройки помнятся', () => {
    const s = store()
    expect(readRef('pit', s)).toBeNull()
    for (const hz of [150, 160, 170]) pushRef('pit', { medianHz: hz, pace: 0.06 }, s)
    expect(readRef('pit', s)).toEqual({ medianHz: 160, pace: 0.06, n: 3 })
    expect(readRef('mia', s)).toBeNull()
    expect(readTakes(s)).toBe(DEFAULT_TAKES); writeTakes(5, s); expect(readTakes(s)).toBe(5); writeTakes(7, s); expect(readTakes(s)).toBe(5)
  })
})
