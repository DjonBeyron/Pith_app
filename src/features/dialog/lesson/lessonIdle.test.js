import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats, lessonVoiceLines, lessonKey } from './lessonScript.js'
import { createLessonRun, LISTEN_MS } from './lessonRun.js'
import { IDLE_SAY_MS, NUDGE_MS } from './lessonIdle.js'
import { levelOf, ringStyle } from './useEarWaves.js'

const tick = () => new Promise(r => setTimeout(r, 0))
const [IDLE, IDLE_PICKED] = MIKAFE_LESSON.idle
// Урок с ручными таймерами: fire(ms) срабатывает все заведённые на ms
async function rig(resume = null) {
  const lesson = lessonOf({ lesson: MIKAFE_LESSON }), said = [], timers = new Map(), armed = []
  let id = 0, t = 0
  const voice = { say: async x => { said.push(x); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  const hear = { arm: (p, i) => armed.push(i), mute() {}, stop() {}, isOff: () => false }
  const run = createLessonRun({ beats: lessonBeats(lesson), idle: lesson.idle, tries: lesson.tries, noTap: lesson.noTap, hideTr: lesson.hideTr, resume, voice, hear, sleep: tick, now: () => t, show() {}, setTimer: (fn, ms) => { timers.set(++id, { fn, ms }); return id }, clearTimer: k => timers.delete(k) })
  const done = run.start()
  const until = async fn => { for (let n = 0; n < 500 && !fn(run.state()); n += 1) await tick() }
  const fire = async ms => { for (const [k, v] of [...timers]) if (v.ms === ms) { timers.delete(k); v.fn() } for (let n = 0; n < 12; n += 1) await tick() }
  await until(s => s.phase === 'you' && s.pills.length)
  return { run, said, armed, done, until, fire, later: () => { t += 1000 } }
}
const end = async r => { r.run.stop(); await r.done }
const count = (r, x) => r.said.filter(s => s === x).length

describe('простой на шаге «ты»', () => {
  it('напоминания озвучиваются голосом Пита', () => {
    const keys = lessonVoiceLines({ lesson: MIKAFE_LESSON }).map(l => l.key)
    for (const t of MIKAFE_LESSON.idle) expect(keys).toContain(lessonKey(t))
  })
  it('долго молчит, не выбрав: сначала пульс кнопки, потом напоминание — один раз за шаг', async () => {
    const r = await rig()
    await r.fire(NUDGE_MS)
    expect(r.run.state().nudge).toBe(true)
    await r.fire(IDLE_SAY_MS)
    expect(count(r, IDLE)).toBe(1)
    expect(r.armed.at(-1)).toBe(-1)
    await r.fire(IDLE_SAY_MS)
    expect(count(r, IDLE)).toBe(1)
    await end(r)
  })
  it('выбрал и молчит: перед повтором фразы — «скажи эту фразу вслух»; касание гасит пульс', async () => {
    const r = await rig()
    await r.fire(NUDGE_MS)
    r.run.tap(1)
    expect(r.run.state().nudge).toBe(false)
    await r.until(s => s.pills[1].s === 'lit ear')
    await r.fire(LISTEN_MS)
    await r.until(s => s.pills[1].s === 'lit ear')
    expect(count(r, IDLE_PICKED)).toBe(1)
    await end(r)
  })
  it('повторное касание слушающей пилюли снимает выбор: слушаем снова все, пилюли обычные', async () => {
    const r = await rig()
    r.later(); r.run.tap(1)
    await r.until(s => s.pills[1].s === 'lit ear')
    expect(r.run.tap(1)).toBe(false) // офсет частых касаний
    r.later()
    expect(r.run.tap(1)).toBe(true)
    expect(r.run.state().picked).toBe(-1)
    expect(r.run.state().pills.every(p => p.s === '')).toBe(true)
    expect(r.armed.at(-1)).toBe(-1)
    await end(r)
  })
  it('продолжение: кнопка перевода — в сохранённом виде, без появления и моргания', async () => {
    const r = await rig({ step: 1, picks: {}, tr: { mode: 'icon', open: false } })
    expect(r.run.state().trMode).toBe('icon')
    expect(r.run.state().blink).toBe(false)
    expect(r.said).not.toContain(MIKAFE_LESSON.hideTr[2])
    await end(r)
  })
})

describe('волны слушающей пилюли', () => {
  it('уровень микрофона → 0…1; каждое следующее кольцо тусклее на любом уровне, а с голосом все ярче', () => {
    expect(levelOf(0.002)).toBe(0)
    expect(levelOf(0.5)).toBe(1)
    for (const v of [0, 0.3, 0.7, 1]) {
      const [a, b, c] = [0, 1, 2].map(k => Number(ringStyle(v, k).opacity))
      expect(a).toBeGreaterThan(b)
      expect(b).toBeGreaterThan(c)
    }
    for (const k of [0, 1, 2]) expect(Number(ringStyle(1, k).opacity)).toBeGreaterThan(Number(ringStyle(0, k).opacity))
  })
})
