// Репетиция всех образцов без интерфейса: верные ответы, молчание, «не нажал», повторные касания, без слуха, пауза на каждой реплике и продолжение с чекпойнта.
import { describe, it, expect } from 'vitest'
import { rehearsal, answer, beltChecks, asked, answered } from './rehearsalRig.js'
import { lessonOf, lessonBeats } from '../lesson/lessonScript.js'
import { SAMPLES } from './walk.samples.js'

const LESSONS = SAMPLES.filter(([name]) => !name.includes('визит')).map(([name, , base]) => [name, lessonOf(base)]).filter(([, l]) => l)
const stepsOf = l => [...new Set(lessonBeats(l).filter(b => b.t === 'you').map(b => b.step))]
const range = n => Array.from({ length: n }, (_, i) => i + 1)

async function full(lesson, act, opts) {
  const r = rehearsal(lesson, opts)
  const res = await r.drive(act)
  return { ...r, res }
}
function expectClean(r, lesson, from = 0) {
  const n = stepsOf(lesson).length
  expect(r.res?.done, `репетиция не дошла до конца: шаг ${r.run.state().at}, фаза ${r.run.state().phase}`).toBe(true)
  expect(asked(r.states)).toEqual(range(n).slice(from)) // каждый шаг — ровно один раз и по порядку
  expect(r.states.at(-1).dots).toEqual(Array(n).fill(2))
  expect(beltChecks(r.states)).toEqual([])
}

describe.each(LESSONS)('репетиция «%s»', (name, lesson) => {
  it('все ответы верные; любая пилюля', async () => {
    expectClean(await full(lesson, answer()), lesson)
    expectClean(await full(lesson, answer(s => s.pills.length - 1)), lesson)
  })
  it('молчит: напоминание, затем касание; слушает и не слышит — Пит говорит сам и принимает', async () => {
    let waits = 0
    const r = await full(lesson, (s, run, api) => {
      if (s.picked < 0) { if (waits++ % 3 < 2) return false; api.pass(800); run.tap(0); return true }
      return false // в микрофон ничего не сказали
    })
    expectClean(r, lesson)
    if (lesson.idle[0]) expect(r.said).toContain(lesson.idle[0])
  })
  it('говорит, не выбрав; касается дважды; выключает микрофон повторным касанием', async () => {
    let n = 0
    const r = await full(lesson, (s, run, api) => {
      if (s.picked < 0) { run.heard.stray(0); api.pass(800); expect(run.tap(0)).toBe(true); expect(run.tap(0)).toBe(false); return true }
      if (s.pills[s.picked]?.s !== 'lit ear') return false
      if (n++ % 4 === 0) { api.pass(800); run.tap(s.picked); return true }
      run.heard.phrase(s.picked); return true
    })
    expectClean(r, lesson)
  })
  it('слуха нет совсем; перевод уже скрыт', async () => {
    const touch = (s, run, api) => { if (s.picked >= 0 || !s.pills.length) return false; api.pass(800); run.tap(0); return true }
    expectClean(await full(lesson, touch, { off: true }), lesson)
    expectClean(await full(lesson, touch, { off: true, open: false }), lesson)
  })
  it('вышел на любой реплике и продолжил: пройденные шаги не повторяются, урок доходит до конца', async () => {
    const total = (await full(lesson, answer())).said.length
    const n = stepsOf(lesson).length, problems = []
    for (let stopAt = 1; stopAt <= total; stopAt++) {
      let first = null
      first = rehearsal(lesson, { onSay: k => { if (k === stopAt) first.run.stop() } })
      const res = await first.drive(answer())
      expect(res?.done, `выход на реплике ${stopAt}`).toBe(false)
      const step = answered(first.states.at(-1))
      const next = await full(lesson, answer(), { resume: { step, picks: first.run.picks() } })
      if (!next.res?.done) problems.push(`реплика ${stopAt}: не дошла до конца`)
      const again = asked(next.states).join(), want = range(n).slice(step).join()
      if (again !== want) problems.push(`реплика ${stopAt} («${first.said.at(-1)}»), пройдено ${step} из ${n}: спрошены шаги [${again}], ждали [${want}]`)
      for (const b of beltChecks(next.states)) problems.push(`реплика ${stopAt}: ${b}`)
      expect(Object.keys(next.res?.picks ?? {}).length).toBeGreaterThanOrEqual(n)
    }
    expect([...new Set(problems)]).toEqual([])
  }, 30000)
})
