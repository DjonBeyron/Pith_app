import { describe, it, expect } from 'vitest'
import { createMouthSync } from './mouthSync.js'

// Рот по громкости + округлые формы по буквам (владелец 2026-12-23: «рта буквы О нет»)
function run(words, level) {
  const audio = { currentTime: 0, paused: false, seeking: false, readyState: 4 }
  let frame = null, wall = 0
  const seen = []
  const lv = { hz: 100, levels: new Array(400).fill(level) }
  const sync = createMouthSync(audio, words, c => seen.push(c), { raf: f => { frame = f; return 1 }, caf: () => {}, now: () => wall, isHidden: () => false, lv })
  const step = t => { wall += 16; audio.currentTime = t; const f = frame; frame = null; f?.() }
  sync.start()
  for (let t = 0.02; t < 1; t += 0.02) step(t)
  return { seen, sync, step }
}

describe('mouthSync — округлый рот на «о / у / w» при рте по громкости', () => {
  it('громко и по буквам «о» → код E; «у / w» → F; «а» → D (v3.3.591: форма открытого рта — по буквам, mouthEnvPick.js)', () => {
    expect(run([{ word: 'no', start: 0, end: 1 }], 0.8).seen).toContain('E')
    expect(run([{ word: 'you', start: 0, end: 1 }], 0.8).seen).toContain('F')
    const plain = run([{ word: 'cat', start: 0, end: 1 }], 0.8).seen
    expect(plain).toContain('D') // «a» — широко; округлых форм у «cat» нет
    expect(plain.some(c => c === 'E' || c === 'F')).toBe(false)
  })
  it('тихо — рот закрыт, даже если по буквам идёт «о» (когда открыт — решает громкость)', () => {
    expect(run([{ word: 'no', start: 0, end: 1 }], 0.01).seen.every(c => c === 'closed')).toBe(true)
  })
  it('новые тайминги пересобирают дорожку букв', () => {
    const r = run([{ word: 'cat', start: 0, end: 1 }], 0.8)
    r.sync.setTimings([{ word: 'no', start: 0, end: 2 }])
    for (let t = 1.2; t < 1.5; t += 0.02) r.step(t) // форма держится не меньше 70 мс — смена не мгновенная
    expect(r.seen.at(-1)).toBe('E')
  })
})
