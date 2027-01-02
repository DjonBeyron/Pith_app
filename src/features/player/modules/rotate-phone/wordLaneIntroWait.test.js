import { describe, it, expect } from 'vitest'
import { createStudentGame, stepStudent, FAIL_Y, INTRO_WAIT_MS } from './wordLaneStudent.js'
import { PASS_PHRASES } from '../../../pitrace/intro/introPass.js'
import { rig, W, CHUNK } from './wordEarTestKit.js'
import { createWordListener } from './wordLaneListen.js'

// Журнал владельца (iPhone, v3.3.621, первая игра голосом): слово pillow — голос 384 мс, через 256 мс тишины запрошен итог Vosk,
// ещё через 13 мс игра вынесла «не успел», а итог «не знаю» (не 0,66 · знаю 1) пришёл через 42 мс ПОСЛЕ вердикта. Слово ушло как «не успел».
// Теперь в игре-знакомстве (step.pass) вердикт ждёт, пока ученик говорит или итог в пути (pend). Обычная игра pend не читает вовсе.
const DT = 16
const chunks = ['кошка']
const mk = pass => createStudentGame({ step: { id: 's', lang: 'ru', labels: [], reps: [{ parts: [0], lane: 0 }], ...(pass ? { pass: PASS_PHRASES } : {}) }, chunks, maxTries: 1 })
/** Прогон: input(t, g) → входы кадра; → [{ t, type, pass }] */
const run = (g, input, until = 9000) => {
  const out = []
  for (let t = 0; t <= until; t += DT) for (const e of stepStudent(g, t, input(t, g))) out.push({ t, type: e.type, pass: !!e.rep?.pass })
  return out
}
const failOf = evs => evs.find(e => e.type === 'fail')

describe('игра-знакомство: «не успел» ждёт итог распознавателя', () => {
  const plainFail = failOf(run(mk(true), () => ({}))).t // без голоса: когда слово уходит само

  it('итог в пути (pend) — вердикта нет; пришло «не знаю» через 40 мс — слово уходит как «не знаю», а не «не успел»', () => {
    const g = mk(true)
    let passAt = null
    const evs = run(g, (t, game) => {
      const rep = game.reps[0]
      if (t >= plainFail + 40 && passAt == null && rep.state === 'fly') { rep.pass = true; passAt = t } // движок пилюль: слушатель сообщил pass → rep.pass
      return { pend: t >= plainFail - 300 && passAt == null }
    })
    const f = failOf(evs)
    expect(passAt).not.toBeNull()
    expect(f.pass).toBe(true); expect(f.t).toBe(passAt) // в том же кадре, без доп. ожидания
    expect(evs.filter(e => e.type === 'fail')).toHaveLength(1)
  })
  it('итог так и не пришёл — «не успел» выносится не позже INTRO_WAIT_MS (и пока пилюля ещё видна)', () => {
    const f = failOf(run(mk(true), () => ({ pend: true })))
    expect(f.pass).toBe(false)
    expect(f.t).toBeGreaterThan(plainFail + 300); expect(f.t).toBeLessThanOrEqual(plainFail + INTRO_WAIT_MS + DT)
  })
  it('во время ожидания слово ещё можно принять: итог оказался самим словом — оно засчитано', () => {
    const g = mk(true)
    const evs = run(g, t => ({ pend: true, seq: t >= plainFail + 60 ? [0] : [], confirmed: t >= plainFail + 60 }))
    expect(evs.some(e => e.type === 'claim')).toBe(true); expect(failOf(evs)).toBeUndefined()
  })
  it('без pend знакомство ведёт себя как раньше', () => { expect(failOf(run(mk(true), () => ({ pend: false }))).t).toBe(plainFail) })
})

describe('страж: обычная игра (без step.pass) не изменилась', () => {
  it('pend ей безразличен: события и их время совпадают кадр в кадр', () => {
    const a = run(mk(false), () => ({})), b = run(mk(false), () => ({ pend: true }))
    expect(b).toEqual(a); expect(failOf(a).t).toBe(failOf(run(mk(true), () => ({}))).t)
    expect(mk(false).passWait).toBe(false); expect(mk(true).passWait).toBe(true)
  })
  it('граница «не успел» та же', () => { expect(FAIL_Y).toBe(96) })
})

describe('слушатель: awaiting() — ученик говорит или итог в пути', () => {
  it('последовательность из журнала: голос → тишина → итог запрошен (awaiting) → итог «не знаю» [не 0,66 · знаю 1] → pass', async () => {
    let t = 0, id = 0
    const timers = new Map(), sessions = [], seen = []
    const listen = async (model, grammar, cb) => { const s = { cb, stops: [] }; sessions.push(s); cb.onReady?.(); return { stop(why) { s.stops.push(why ?? null) }, cancel() {} } }
    const l = createWordListener({ targets: ['подушка'], expected: 1, maxWords: 2, lang: 'ru', earRule: true, pass: PASS_PHRASES, listen, runtime: { getModel: () => 'M', snapshot: () => ({}) }, onChange: s => seen.push(s), now: () => t,
      setTimer: (fn, ms) => { timers.set(++id, { fn, at: t + ms }); return id }, clearTimer: k => timers.delete(k) })
    const feed = (ms, rms) => { for (let k = 0; k < ms; k += CHUNK) { sessions.at(-1).cb.onLevel(rms); t += CHUNK; for (const [k2, x] of [...timers]) if (x.at <= t) { timers.delete(k2); x.fn() } } }
    l.start(); await new Promise(r => setTimeout(r, 0)); feed(300, 0.0002)
    expect(l.awaiting()).toBe(false)           // тишина: ждать нечего
    feed(384, 0.2)
    expect(l.awaiting()).toBe(true)            // говорит
    feed(260, 0.0002)                          // тишина: правило слова просит итог
    expect(sessions[0].stops.length).toBeGreaterThan(0)
    expect(l.awaiting()).toBe(true)            // итог запрошен и ещё не пришёл — в журнале именно тут игра вынесла «не успел»
    t += 42
    sessions[0].cb.onResult('не знаю', { words: [W('не', 0.66), W('знаю', 1)] })
    expect(seen.at(-1).pass).toBe(1); expect(seen.at(-1).seq).toEqual([])
    feed(400, 0.0002)
    expect(l.awaiting()).toBe(false)           // итог пришёл — новый заход никого не ждёт
    l.dispose()
  })
  it('обычная игра (нет pass): «не знаю» в итоге — не pass', async () => {
    const r = rig({ targets: ['подушка'], lang: 'ru' }); await r.open()
    r.voice(384); r.still(260)
    r.cur().cb.onResult('не знаю', { words: [W('не', 0.66), W('знаю', 1)] })
    expect(r.seen.at(-1).pass).toBeUndefined()
    r.l.dispose()
  })
})
