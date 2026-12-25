import { describe, it, expect } from 'vitest'
import { levelsOf, mouthEnvOf } from './dialogMouthEnv.js'
import { createMouthSync, envShape, envNext } from '../../scene/v2/mouthSync.js'

const tone = (sec, amp, rate = 8000) => Float32Array.from({ length: sec * rate }, (_, i) => Math.sin(i / 3) * amp)
const join = (...parts) => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }

describe('рот Мии по громкости файла (v3.3.476)', () => {
  it('огибающая: тишина — 0, громкий слог — 1, тихий — доля', () => {
    const lv = levelsOf(join(tone(0.5, 0), tone(0.5, 0.8), tone(0.5, 0.2)), 8000)
    expect(lv.hz).toBe(40); expect(lv.levels.length).toBe(60)
    expect(lv.levels[5]).toBe(0); expect(lv.levels[30]).toBeGreaterThan(0.9); expect(lv.levels[50]).toBeGreaterThan(0.15); expect(lv.levels[50]).toBeLessThan(0.4)
    expect(levelsOf(tone(0.5, 0), 8000)).toBe(null)
  })
  it('огибающая файла считается один раз; нет буфера — null (рот по таймингам)', () => {
    let reads = 0
    const buf = { sampleRate: 8000, getChannelData: () => { reads++; return tone(0.5, 0.5) } }
    const a = mouthEnvOf('blob:a', () => buf)
    expect(mouthEnvOf('blob:a', () => buf)).toBe(a); expect(reads).toBe(1)
    expect(mouthEnvOf('blob:x', () => null)).toBe(null); expect(mouthEnvOf(null)).toBe(null)
  })
  it('рот сцены идёт по громкости, а не по таймингам слов: в тишине закрыт, хотя «слово» по таймингам идёт', () => {
    expect([envShape(0), envShape(0.2), envShape(0.9)]).toEqual(['closed', 'half', 'open'])
    const lv = levelsOf(join(tone(0.5, 0), tone(0.5, 0.8)), 8000)
    const audio = { currentTime: 0.2, paused: false, seeking: false, readyState: 4 }
    const seen = []; let wall = 0
    const sync = createMouthSync(audio, [{ word: 'cat', start: 0, end: 1 }], s => seen.push(s), { raf: () => 1, caf: () => {}, now: () => wall, lv, isHidden: () => false })
    sync.start(); expect(seen.at(-1)).toBe('closed')
    sync.stop(); audio.currentTime = 0.75; wall = 500; sync.start(); expect(seen.at(-1)).not.toBe('closed') // открыт; какая форма — по буквам слова (mouthEnvPick.js)
  })
  it('v3.3.478: огибающая из общего списка (прогрев) главнее буфера; рот без задержки закрывается в тишине и берёт огибающую, появившуюся во время реплики', async () => {
    const { setVoiceEnv, dropVoiceEnv } = await import('../../../shared/lib/voiceEnv.js')
    const lv = levelsOf(join(tone(0.5, 0.8), tone(0.5, 0)), 8000)
    setVoiceEnv(['https://x/a.mp3', 'blob:a2'], lv)
    expect(mouthEnvOf('blob:a2', () => null)).toBe(lv); dropVoiceEnv(['https://x/a.mp3', 'blob:a2']); expect(mouthEnvOf('blob:a2', () => null)).toBe(null)
    const audio = { currentTime: 0.25, paused: false, seeking: false, readyState: 4 }
    const seen = []; let wall = 0, cur = null, tick = null
    const sync = createMouthSync(audio, [{ word: 'cat', start: 0, end: 1 }], s => seen.push(s), { raf: f => { tick = f; return 1 }, caf: () => {}, now: () => wall, lv: () => cur, isHidden: () => false })
    sync.start(); expect(seen.at(-1)).toBe('open') // огибающей ещё нет — по таймингам слова
    cur = lv; audio.currentTime = 0.3; wall = 20; tick(); expect(seen.at(-1)).not.toBe('closed')
    audio.currentTime = 0.8; wall = 60; tick(); expect(seen.at(-1)).not.toBe('closed') // форма держится: рот не дёргается
    wall = 100; tick(); expect(seen.at(-1)).toBe('closed') // тишина в файле дольше 70 мс: закрыт, хотя «слово» по таймингам ещё идёт
  })
  it('v3.3.479: рот не дёргается — пороги с запасом, провал громкости внутри слова рот не закрывает', () => {
    expect(envNext('closed', 0.2)).toBe('half'); expect(envNext('half', 0.09)).toBe('half'); expect(envNext('half', 0.05)).toBe('closed')
    expect(envNext('open', 0.4)).toBe('open'); expect(envNext('open', 0.3)).toBe('half'); expect(envNext('half', 0.4)).toBe('half'); expect(envNext('half', 0.5)).toBe('open')
    // речь с быстрыми провалами (каждые 25 мс 0.6 ↔ 0.09): раньше рот хлопал на каждом, теперь остаётся открытым / приоткрытым и ни разу не закрывается
    const lv = { hz: 40, levels: Float32Array.from({ length: 40 }, (_, i) => (i % 2 ? 0.09 : 0.6)) }
    const audio = { currentTime: 0, paused: false, seeking: false, readyState: 4 }
    const seen = []; let wall = 0, tick = null
    const sync = createMouthSync(audio, [], s => seen.push(s), { raf: f => { tick = f; return 1 }, caf: () => {}, now: () => wall, lv, isHidden: () => false })
    sync.start()
    for (let ms = 16; ms < 950; ms += 16) { wall = ms; audio.currentTime = ms / 1000; tick() }
    expect(seen).not.toContain('closed')
    expect(seen.filter((x, i) => i && x !== seen[i - 1]).length).toBeLessThan(10) // смен формы за секунду — как слогов, а не как окон громкости
  })
})
