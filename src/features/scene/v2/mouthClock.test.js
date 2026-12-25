import { describe, it, expect } from 'vitest'
import { createMouthClock, mouthLeadSec, mouthLevelAt, MOUTH_LEAD_MS, CLOCK_MAX_AHEAD_MS } from './mouthClock.js'
import { createMouthDiag, bestMouthLag } from './mouthDiag.js'
import { createMouthSync, ENV_CLOSE_MS } from './mouthSync.js'

// Ступенчатые часы: значение обновляется раз в stepMs (как <audio> на iPhone), опрос — каждый кадр
const steppedRun = (clock, { stepMs, frames = 120, frameMs = 16 }) => {
  const errs = []
  let held = 0
  for (let i = 1; i <= frames; i++) {
    const wall = i * frameMs, truth = wall / 1000
    if (Math.floor(wall / stepMs) !== Math.floor((wall - frameMs) / stepMs)) held = Math.floor(wall / stepMs) * stepMs / 1000 // часы обновились где-то внутри кадра
    errs.push({ wall, err: (clock.read(held, wall, 1) - truth) * 1000, raw: (held - truth) * 1000 })
  }
  return errs
}

describe('mouthClock — время файла между обновлениями часов', () => {
  it('часы идут каждый кадр: оценка равна часам', () => {
    const c = createMouthClock()
    for (let i = 0; i < 50; i++) expect(c.read(i * 0.016, i * 16, 1)).toBeCloseTo(i * 0.016, 6)
  })
  it('часы ступеньками 100 и 250 мс: сырые отстают до шага, оценка — не дальше кадра от истины', () => {
    for (const stepMs of [100, 250]) {
      const run = steppedRun(createMouthClock(), { stepMs }).filter(e => e.wall > stepMs * 3) // шаг узнаётся после двух изменений
      expect(Math.min(...run.map(e => e.raw))).toBeLessThan(-stepMs * 0.8)
      for (const e of run) { expect(e.err).toBeGreaterThan(-17); expect(e.err).toBeLessThan(17) }
    }
  })
  it('часы стоят (начало реплики, буферизация): оценка их не обгоняет дальше шага с запасом и назад не идёт', () => {
    const c = createMouthClock()
    expect(c.read(0.02, 0, 1)).toBe(0.02)
    for (let w = 16; w < 400; w += 16) expect(c.read(0.02, w, 1)).toBe(0.02) // шаг неизвестен — по часам как есть
    let last = 0
    for (let w = 400; w < 800; w += 16) last = c.read(0.02 + (w - 400) / 1000, w, 1) // пошли каждый кадр
    const stood = []
    for (let w = 800; w < 1400; w += 16) stood.push(c.read(0.404, w, 1)) // встали
    expect(Math.max(...stood) - 0.404).toBeLessThan(0.06)
    expect(Math.max(...stood) - 0.404).toBeLessThan(CLOCK_MAX_AHEAD_MS / 1000)
    expect(stood.every((v, i) => !i || v >= stood[i - 1])).toBe(true)
    expect(last).toBeGreaterThan(0.38)
  })
  it('перемотка назад и reset сбрасывают опоры; скорость 1,5× досчитывается в секундах файла', () => {
    const c = createMouthClock()
    for (let i = 0; i < 20; i++) c.read(1 + i * 0.016, i * 16, 1)
    expect(c.read(0.2, 336, 1)).toBe(0.2)
    c.reset()
    expect(c.read(3, 400, 1)).toBe(3)
    const f = createMouthClock()
    f.read(0, 0, 1.5); f.read(0.15, 100, 1.5); f.read(0.3, 200, 1.5)
    expect(f.read(0.3, 250, 1.5)).toBeCloseTo(0.375, 3)
  })
  it('упреждение: кадр / таймер / скорость; у буфера игры задержка вывода не вычитается второй раз; уровень: открыться — через упреждение, закрыться — через половину', () => {
    expect(mouthLeadSec()).toBeCloseTo(MOUTH_LEAD_MS / 1000, 6)
    expect(mouthLeadSec({ pollMs: 40 })).toBeCloseTo((MOUTH_LEAD_MS + 20) / 1000, 6)
    expect(mouthLeadSec({ rate: 1.5 })).toBeCloseTo(MOUTH_LEAD_MS * 1.5 / 1000, 6)
    expect(mouthLeadSec({ outLagMs: 20 })).toBeCloseTo((MOUTH_LEAD_MS - 20) / 1000, 6)
    expect(mouthLeadSec({ outLagMs: 20, audio: { isBufferAudio: true } })).toBeCloseTo(MOUTH_LEAD_MS / 1000, 6)
    const burst = sec => (sec >= 1 && sec < 2 ? 1 : 0)
    expect(mouthLevelAt(burst, 0.97, 0.04)).toBe(1)  // звук начнётся через 30 мс — рот уже открывается
    expect(mouthLevelAt(burst, 1.97, 0.04)).toBe(1)  // до конца звука 30 мс — ещё открыт
    expect(mouthLevelAt(burst, 1.985, 0.04)).toBe(0) // за половину упреждения до конца — закрывается
    expect(mouthLevelAt(burst, 0.97, 0)).toBe(0)
  })
})

describe('mouthSync — рот по громкости: упреждение и выдержки', () => {
  // огибающая 40 Гц: тишина 0,5 с → громко 0,5 с → тишина
  const lv = { hz: 40, levels: Float32Array.from({ length: 80 }, (_, i) => (i >= 20 && i < 40 ? 1 : 0)) }
  const run = lead => {
    const audio = { currentTime: 0, paused: false, seeking: false, readyState: 4, playbackRate: 1 }
    const seen = []; let wall = 0, frame = null
    const sync = createMouthSync(audio, [], s => seen.push({ s, t: audio.currentTime }), { raf: f => { frame = f; return 1 }, caf: () => {}, now: () => wall, isHidden: () => false, lv, lead })
    sync.start()
    for (let ms = 8; ms < 1400; ms += 8) { wall = ms; audio.currentTime = ms / 1000; frame() }
    return { half: seen.find(x => x.s !== 'closed')?.t, open: seen.find(x => x.s === 'D')?.t, closed: seen.find(x => x.s === 'closed' && x.t > 0.6)?.t } // слов нет — общая форма по громкости: C приоткрыт, D широко
  }
  it('без упреждения: открыт на фронте, «широко» — сразу следом (не через 110 мс), закрыт сразу после конца звука (не через 70–110 мс)', () => {
    const r = run(0)
    expect(r.half).toBeGreaterThan(0.48); expect(r.half).toBeLessThanOrEqual(0.5)
    expect(r.open - r.half).toBeLessThan(0.03)
    expect(r.closed).toBeGreaterThanOrEqual(1.0); expect(r.closed).toBeLessThan(1.0 + (ENV_CLOSE_MS - 30) / 1000)
  })
  it('с упреждением по умолчанию: рот открывается на 20–60 мс раньше звука, закрывается не раньше его конца', () => {
    const r = run(null)
    expect(0.5 - r.half).toBeGreaterThan(0.02); expect(0.5 - r.half).toBeLessThan(0.06)
    expect(r.closed).toBeGreaterThanOrEqual(0.99); expect(r.closed).toBeLessThan(1.03)
  })
})

describe('mouthSync — огибающая досчиталась посреди реплики', () => {
  it('рот подхватывает её без закрытия на такт; в итоге реплики — «подхвачена на N мс», а когда была готова заранее — «готова за N мс до старта»', async () => {
    const { setVoiceEnv, dropVoiceEnv } = await import('../../../shared/lib/voiceEnv.js')
    const { setSceneTraceEnabled, sceneTraceLines, resetSceneTrace } = await import('./sceneTrace.js')
    setSceneTraceEnabled(true); resetSceneTrace()
    const lv = { hz: 40, levels: Float32Array.from({ length: 80 }, () => 1) }
    const play = (late, startWall) => {
      const audio = { currentTime: 0, paused: false, seeking: false, readyState: 4, playbackRate: 1 }
      const seen = []; let wall = startWall, frame = null, cur = late ? null : lv
      const sync = createMouthSync(audio, [{ word: 'а', start: 0, end: 2 }], s => seen.push(s), { raf: f => { frame = f; return 1 }, caf: () => {}, now: () => wall, isHidden: () => false, lv: () => cur })
      sync.start()
      for (let ms = 16; ms < 1000; ms += 16) { wall = startWall + ms; audio.currentTime = ms / 1000; if (late && ms >= 400) cur = lv; frame() }
      sync.stop()
      return seen.slice(0, -1)
    }
    setVoiceEnv(['test:env'], lv)
    expect(play(true, 1e9)).not.toContain('closed') // по таймингам рот был открыт — на подхвате не захлопнулся
    expect(sceneTraceLines().at(-1)).toMatch(/рот к огибающей: лаг -?\d+ мс \(совп\. \d+ %\); огибающая подхвачена на 400 мс реплики/)
    play(false, 2e9)
    expect(sceneTraceLines().at(-1)).toMatch(/огибающая готова за \d+ мс до старта/)
    dropVoiceEnv(['test:env'])
  })
})

describe('mouthDiag — строка «рот: …»', () => {
  it('лучший сдвиг рта к огибающей находится со знаком: минус — рот раньше', () => {
    const lv = { hz: 40, levels: Float32Array.from({ length: 160 }, (_, i) => (Math.floor(i / 12) % 2 ? 1 : 0)) }
    const t = new Float32Array(240), open = new Uint8Array(240)
    const gate = sec => { const i = Math.floor(sec * 40); return i >= 0 && i < 160 && Math.floor(i / 12) % 2 ? 1 : 0 }
    for (let i = 0; i < 240; i++) { t[i] = i * 0.016; open[i] = gate(t[i] + 0.04) } // рот показывает то, что прозвучит через 40 мс
    const r = bestMouthLag(t, open, 240, lv, 0.12)
    expect(Math.abs(r.lag + 40)).toBeLessThanOrEqual(15)
    expect(r.match).toBeGreaterThan(0.9)
    expect(bestMouthLag(t, open, 5, lv, 0.12)).toBe(null)
  })
  it('итог: шаг часов, начало реплики, досчёт; мало тактов — null', () => {
    const d = createMouthDiag()
    expect(d.report()).toBe(null)
    let held = 0
    for (let w = 0; w <= 1200; w += 16) { if (w >= 250 && w % 96 === 0) held = (w - 100) / 1000; d.sample(w, held, held + 0.03, false) } // часы стоят 250 мс, потом ступеньки по 96 мс
    const line = d.report({ leadSec: 0.035 })
    expect(line).toMatch(/^рот: часы <audio>\.currentTime, опрос каждый кадр; шаг часов мин\/ср\/макс 96\/96\/96 мс/)
    expect(line).toMatch(/первое изменение через 288 мс, за первые 500 мс набрали 380 мс/)
    expect(line).toMatch(/досчёт ср\/макс 30\/30 мс; упреждение 35 мс; рот не по огибающей/)
    expect(createMouthDiag().report({ audio: { isBufferAudio: true } })).toBe(null)
  })
})
