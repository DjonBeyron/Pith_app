import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'

const tick = () => new Promise(r => setTimeout(r, 0))

describe('паузы между подводкой Пита и фразой', () => {
  it('следующая реплика и фраза пилюли прогреваются (voice.warm) ДО того, как кончится подводка — между подводкой и фразой нет ожидания загрузки буфера', async () => {
    const lesson = lessonOf({ lesson: MIKAFE_LESSON }), log = []
    const voice = { say: async t => { log.push(['say', t]); await tick(); return true }, warm: t => log.push(['warm', t]), stop() {}, hitOf: () => null, speaking: () => false }
    let clock = 0, run = null
    run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, hideTr: lesson.hideTr, voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: tick, now: () => (clock += 1000), show: s => { if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    await Promise.race([run.start(), new Promise(r => setTimeout(r, 400))])
    const idx = (k, t) => log.findIndex(([a, b]) => a === k && b === t)
    expect(idx('warm', 'Hi! Welcome to Mikafe.')).toBeGreaterThan(-1)
    expect(idx('warm', 'Hi! Welcome to Mikafe.')).toBeLessThan(idx('say', lesson.steps[0].bridge[0])) // фраза прогрета до конца подводки «итак, ты заходишь…»
    expect(idx('warm', 'Hello')).toBeGreaterThan(-1) // пилюля «Hello» — прогрета при касании, до подводки «попробуй сказать»
    const lead = log.findIndex(([a, b]) => a === 'say' && lesson.tries.includes(b))
    expect(log.findIndex(([a, b], i) => a === 'warm' && b === 'Hello' && i > lead - 3)).toBeLessThan(lead + 1)
  })
})
