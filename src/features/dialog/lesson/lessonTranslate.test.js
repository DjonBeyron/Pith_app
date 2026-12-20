import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'
import { trIsOpen, trSet } from './lessonTranslate.js'

const tick = () => new Promise(r => setTimeout(r, 0))
// Прогон до конца шага 'order' (второй шаг): что Пит произнёс и как менялся верх
async function play(open) {
  const lesson = lessonOf({ lesson: MIKAFE_LESSON }), said = [], states = []
  let clock = 0
  const voice = { say: async t => { said.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  const hear = { arm() {}, mute() {}, stop() {}, isOff: () => true }
  let run = null
  run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, tr: { isOpen: () => open }, voice, hear, sleep: tick, now: () => (clock += 1000), show: s => { states.push(s); if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
  const res = await run.start()
  return { said, states, res }
}

describe('перевод сверху: переключатель', () => {
  it('по умолчанию закрыто, состояние хранится на модуле', () => {
    expect(trIsOpen()).toBe(false)
    trSet(true); expect(trIsOpen()).toBe(true); trSet(false)
  })
  it('закрыт: Пит НЕ проговаривает перевод со второго шага, но первый шаг и объяснения без перевода звучат', async () => {
    const { said, res } = await play(false)
    expect(res.done).toBe(true)
    expect(said).toContain('это значит, привет, добро пожаловать в Микафе') // первый шаг — всегда
    expect(said).not.toContain('это значит, что вам принести')
    expect(said).not.toContain('это значит, конечно') // ответ Мии тоже перевод
    expect(said).toContain('если не расслышал, вполне нормально переспросить') // объяснение быстрой фразы — не перевод
  })
  it('открыт: Пит проговаривает перевод на всех шагах', async () => {
    const { said } = await play(true)
    expect(said).toContain('это значит, что вам принести')
    expect(said).toContain('это значит, конечно')
  })
  it('перевод в состоянии: первый шаг показан и превращается в кнопку (introEnd), дальше — кнопка-иконка; быстрая фраза без перевода', async () => {
    const { states } = await play(false)
    const first = states.filter(s => s.top?.text === 'Hi! Welcome to Mikafe.')
    expect(first.some(s => s.top.ru && !s.top.introEnd && s.top.intro)).toBe(true)
    expect(first.at(-1).top).toMatchObject({ intro: true, introEnd: true, ruAll: 'Привет! Добро пожаловать в Микафе.' })
    const next = states.filter(s => s.top?.text === 'What can I get you?')
    expect(next.at(-1).top).toMatchObject({ intro: false, ruAll: 'Что вам принести?' })
    expect(next.at(-1).top.ru).toBe('Что вам принести?') // показан/скрыт решает экран по trOpen, перевод в состоянии есть
    const fast = states.find(s => s.top?.hidden)
    expect(fast.top.ruAll).toBe('') // у быстрой фразы нет перевода — нет и кнопки, и точек (LessonTop рисует пусто)
  })
})
