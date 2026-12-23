import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { createLessonRun, IN_MS, QUICK_MS, DEMO_PICK_MS } from './lessonRun.js'

const tick = () => new Promise(r => setTimeout(r, 0))

// Урок до первого хода ученика: log — паузы (sleep, мс) и реплики по порядку
async function play() {
  const log = [], states = []
  const voice = { say: async t => { log.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  const run = createLessonRun({ beats: lessonBeats(lessonOf({ lesson: MIKAFE_LESSON })), voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: async ms => { log.push(ms); await tick() }, show: s => { states.push(s); if (s.phase === 'you') run.stop() } })
  await run.start()
  return { log, states }
}

describe('темп репетиции', () => {
  it('после подводки английская фраза звучит почти сразу (не ждём весь ход ленты) и проявляется на месте', async () => {
    const { log, states } = await play()
    const at = log.indexOf('Hi! Welcome to Mikafe.')
    expect(log[at - 1]).toBe(QUICK_MS)
    expect(QUICK_MS).toBeLessThanOrEqual(250)
    expect(log[at - 2]).toBe('итак, ты заходишь, и тебе говорят')
    expect(states.find(s => s.top?.text === 'Hi! Welcome to Mikafe.').top.fast).toBe(true)
  })
  it('остальные ходы ленты ждут остановки', async () => {
    const { log } = await play()
    expect(log).toContain(IN_MS) // пилюли
  })
  it('Пит сначала «выбирает» пилюлю, потом говорит её', async () => {
    const { log, states } = await play()
    expect(log).toContain(DEMO_PICK_MS)
    const marks = states.map(s => s.pills[0]?.s).filter((s, i, a) => s && s !== a[i - 1])
    expect(marks.slice(0, 3)).toEqual(['demo pick', 'demo', 'demo done'])
  })
})
