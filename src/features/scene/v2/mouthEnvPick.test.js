import { describe, it, expect } from 'vitest'
import { createEnvPicker, lipSlots, buildMouthTrack, codeAtMouth, relLevelAt, LIP_MS } from './mouthEnvPick.js'
import { MIN_HOLD } from './mouthVisemes.js'

// Живой рот по громкости и буквам (владелец 2026-12-25: «рот в некоторых звуках не меняется»)
const flat = (sec, level = 0.8, hz = 40) => ({ hz, levels: Float32Array.from({ length: Math.ceil(sec * hz) }, () => level) })
// Покадровый прогон: [{ t, c }] — форма в каждом кадре 60 Гц
function run(lv, timings, sec, lead = 0) {
  const p = createEnvPicker(), out = []
  for (let ms = 0; ms < sec * 1000; ms += 1000 / 60) out.push({ t: ms / 1000, c: p.pick(lv, timings, ms / 1000, lead, 5000 + ms) })
  return out
}
const runs = frames => frames.reduce((a, f) => { if (a.at(-1)?.c === f.c) a.at(-1).n++; else a.push({ c: f.c, n: 1, t: f.t }); return a }, [])

describe('mouthEnvPick — дорожка букв и губы', () => {
  it('губные «п / б / м» дают смыкание не короче LIP_MS, даже в быстром слове, где дорожка их съела; английские p / b / m — тоже', () => {
    const w = [{ word: 'порепетировать', start: 0, end: 0.9 }]
    const m = buildMouthTrack(w)
    expect(m.track.some(s => s.code === 'A')).toBe(false) // «п» по 40 мс — короче выдержки формы, сосед съел
    expect(m.lips).toHaveLength(2)
    for (const s of m.lips) { expect(s.end - s.at).toBeGreaterThanOrEqual(LIP_MS / 1000 - 0.031); expect(s.at).toBeGreaterThanOrEqual(0); expect(s.end).toBeLessThanOrEqual(0.9) }
    expect(codeAtMouth(m, (m.lips[1].at + m.lips[1].end) / 2)).toBe('A')
    expect(codeAtMouth(m, 2)).toBe('X'); expect(codeAtMouth(null, 0)).toBe('X')
    expect(lipSlots([{ word: 'maybe', start: 0, end: 0.5 }, { word: 'pizza', start: 0.6, end: 1 }])).toHaveLength(3)
    expect(lipSlots(null)).toEqual([]); expect(lipSlots([{ word: 'кот', start: 0, end: 1 }, null, { word: 'м', start: 2, end: 1 }])).toEqual([])
  })
  it('громкость относительно местного максимума: тихая фраза после громкой читается как своя «громкая», но шум не усиливается сверх меры', () => {
    const lv = { hz: 40, levels: Float32Array.from({ length: 160 }, (_, i) => (i < 60 ? 1 : i < 100 ? 0 : 0.4)) } // громко 1,5 с, тишина 1 с, тихо 1,5 с
    expect(relLevelAt(lv, 1)).toBeCloseTo(1, 2)
    expect(relLevelAt(lv, 3.5)).toBeCloseTo(1, 2)   // 0,4 при местном максимуме 0,4
    expect(relLevelAt(lv, 2)).toBe(0)
    expect(relLevelAt(flat(2, 0.06), 1)).toBeCloseTo(0.2, 2) // местный максимум ниже пола 0,3 — делим на пол
    expect(relLevelAt(null, 1)).toBe(0)
  })
})

describe('mouthEnvPick — форма в кадре', () => {
  it('ровная громкость, длинные слова: форма меняется на слогах, не стоит дольше 300 мс и не мелькает чаще выдержки; «о / у» округляют, губы смыкаются', () => {
    const words = [{ word: 'порепетировать', start: 0.1, end: 1.1 }, { word: 'справляешься', start: 1.2, end: 2.1 }, { word: 'английском', start: 2.2, end: 3 }, { word: 'попробуем', start: 3.1, end: 3.9 }]
    const lv = flat(4); for (const s of lipSlots(words)) for (let i = Math.floor(s.at * 40); i <= Math.floor(s.end * 40); i++) lv.levels[i] = 0.4 // на смычках звук тише
    const r = runs(run(lv, words, 4))
    const open = r.filter(x => x.c !== 'closed')
    expect(Math.max(...open.map(x => x.n)) * 1000 / 60).toBeLessThan(300)
    expect(open.length).toBeGreaterThan(25)
    const codes = new Set(open.map(x => x.c))
    for (const c of ['A', 'D', 'E', 'F', 'C']) expect(codes.has(c), c).toBe(true)
    // мелькание: короче выдержки стоят только губы и форма перед ними
    const short = open.filter((x, i) => x.n * 1000 / 60 < MIN_HOLD * 1000 - 17 && x.c !== 'A' && open[i + 1]?.c !== 'A' && i < open.length - 1)
    expect(short).toEqual([])
    expect(r.filter(x => x.c === 'A').every(x => x.n <= 6)).toBe(true) // губы — на 2–6 кадров, не дольше
  })
  it('тихо — рот закрыт, что бы ни было по буквам; в паузе файла закрывается, хотя слово по таймингам идёт; между словами при идущем звуке — общая форма, а не замирание', () => {
    expect(run(flat(1, 0.01), [{ word: 'мама', start: 0, end: 1 }], 1).every(f => f.c === 'closed')).toBe(true)
    const gap = { hz: 40, levels: Float32Array.from({ length: 80 }, (_, i) => (i >= 30 && i < 50 ? 0 : 0.9)) } // тишина 0,75…1,25 с
    const g = run(gap, [{ word: 'заказать', start: 0, end: 2 }], 2)
    expect(g.filter(f => f.t > 0.85 && f.t < 1.2).every(f => f.c === 'closed')).toBe(true)
    expect(g.find(f => f.t > 1.3).c).not.toBe('closed')
    const between = run(flat(2), [{ word: 'да', start: 0, end: 0.5 }, { word: 'нет', start: 1.5, end: 2 }], 2).filter(f => f.t > 0.7 && f.t < 1.4)
    expect([...new Set(between.map(f => f.c))]).toEqual(['C']) // одна ровная форма на весь промежуток; после «а» (D) — полуоткрытая, чтобы не сливалась с гласной
  })
  it('губы не смыкаются на местном максимуме громкости (тайминг промахнулся), а на провале — смыкаются; средняя громкость прикрывает форму', () => {
    const w = [{ word: 'ама', start: 0, end: 0.9 }]
    expect(run(flat(1), w, 0.9).some(f => f.c === 'A')).toBe(false)
    const dip = { hz: 40, levels: Float32Array.from({ length: 40 }, (_, i) => (i >= 16 && i < 20 ? 0.3 : 1)) } // «м» ≈ 0,4…0,5 с — тише гласных
    expect(run(dip, w, 0.9).some(f => f.c === 'A')).toBe(true)
    const soft = { hz: 40, levels: Float32Array.from({ length: 80 }, (_, i) => (i < 40 ? 1 : 0.35)) }
    const s = run(soft, [{ word: 'ааааааа', start: 0, end: 2 }], 1.4)
    expect(s.find(f => f.t > 0.3).c).toBe('D'); expect(s.at(-1).c).toBe('C') // «а» широко → полуоткрыт, когда стало вдвое тише местного максимума
  })
  it('английская речь (Мия): формы по сочетаниям букв — округление, трубочка, губы', () => {
    const words = [{ word: 'Would', start: 0, end: 0.3 }, { word: 'you', start: 0.3, end: 0.5 }, { word: 'like', start: 0.5, end: 0.8 }, { word: 'some', start: 0.8, end: 1.1 }, { word: 'more', start: 1.1, end: 1.5 }, { word: 'pizza', start: 1.5, end: 2 }]
    const dips = flat(2); for (const s of lipSlots(words)) for (let i = Math.floor(s.at * 40); i <= Math.floor(s.end * 40); i++) dips.levels[i] = 0.4
    const codes = new Set(run(dips, words, 2).map(f => f.c))
    for (const c of ['F', 'D', 'E', 'A']) expect(codes.has(c), c).toBe(true)
  })
  it('seed: огибающая подхвачена посреди слова — рот не закрывается на такт; reset возвращает к закрытому', () => {
    const p = createEnvPicker()
    p.seed('open', 100)
    expect(p.pick(flat(1, 0.09), [], 0.5, 0, 110)).not.toBe('closed') // между порогами закрытия и открытия открытый рот держится
    p.reset()
    expect(p.pick(flat(1, 0.09), [], 0.5, 0, 200)).toBe('closed')
  })
})
