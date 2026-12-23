import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats, lessonVoiceLines, lessonKey } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'
import { trIsOpen, trSet } from './lessonTranslate.js'

const tick = () => new Promise(r => setTimeout(r, 0))
const HIDE = MIKAFE_LESSON.hideTr
// Прогон урока до конца: что Пит произнёс и как менялся верх; open — открыт ли перевод к моменту, когда его скрывает Пит (hide() закрывает)
async function play(open0, resume = null) {
  const lesson = lessonOf({ lesson: MIKAFE_LESSON }), said = [], states = [], openAt = {}
  let clock = 0, open = open0
  const voice = { say: async t => { said.push(t); openAt[t] = open; await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  const hear = { arm() {}, mute() {}, stop() {}, isOff: () => true }
  let run = null
  run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, resume, hideTr: lesson.hideTr, tr: { isOpen: () => open, hide: () => { open = false } }, voice, hear, sleep: tick, now: () => (clock += 1000), show: s => { states.push(s); if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
  const res = await run.start()
  return { said, states, res, openAt }
}
const MEAN_HELLO = 'это значит, привет, добро пожаловать в Микафе', MEAN_ORDER = 'это значит, что вам принести', MEAN_SURE = 'это значит, конечно'
const PILL_HELLO = 'это значит, привет' // перевод пилюли, которую Пит показывает сам (шаг hello, pick 0)

describe('перевод: переключатель', () => {
  it('по умолчанию закрыто, состояние хранится на модуле', () => {
    expect(trIsOpen()).toBe(false)
    trSet(true); expect(trIsOpen()).toBe(true); trSet(false)
  })
  it('реплика про скрытие перевода — три отдельные озвучиваемые части в данных урока и в списке реплик для озвучки', () => {
    expect(HIDE).toEqual(['у тебя отлично получается, давай я скрою перевод', 'и не буду его проговаривать', 'ты можешь вернуть его вот на эту кнопку'])
    expect(lessonOf({ lesson: MIKAFE_LESSON }).hideTr).toEqual(HIDE)
    const lines = lessonVoiceLines({ lesson: MIKAFE_LESSON })
    for (const t of HIDE) expect(lines.some(l => l.key === lessonKey(t) && l.who === 'pit')).toBe(true)
  })
  it('первые две реплики с переводом звучат всегда, перед третьей — предупреждение, дальше при закрытом переводе молчат (и перевод фразы, и перевод пилюль)', async () => {
    const { said, res } = await play(false)
    expect(res.done).toBe(true)
    const at = t => said.indexOf(t)
    expect(at(MEAN_HELLO)).toBeGreaterThanOrEqual(0) // первая
    expect(at(MEAN_ORDER)).toBeGreaterThan(at(MEAN_HELLO)) // вторая
    expect(HIDE.map(at)).toEqual([...HIDE.map(at)].sort((x, y) => x - y)) // три части подряд
    expect(at(HIDE[0])).toBeGreaterThan(at(MEAN_SURE)) // объяснение — после перевода третьей
    expect(said).toContain(MEAN_SURE) // третья звучит перед объяснением
    expect(said).not.toContain('это значит, хорошо') // четвёртая и дальше — закрыто
    expect(said.filter(t => /^это (значит|переводится как)/.test(t)).length).toBe(5) // три фразы сверху + переводы пилюль, которые Пит показал в шагах 1 и 2
    expect(said).toContain(PILL_HELLO)
    expect(said).toContain('если не расслышал, вполне нормально переспросить') // объяснение быстрой фразы — не перевод
    expect(said.some(t => t.startsWith('по-русски это'))).toBe(false)
  })
  it('открыт к моменту третьей реплики (Пит не закрыл — переключатель включён): переводы звучат везде', async () => {
    const lesson = lessonOf({ lesson: MIKAFE_LESSON }), said = []
    const voice = { say: async t => { said.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
    let clock = 0, run = null
    run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, resume: { step: 2, picks: {} }, tr: { isOpen: () => true, hide() {} }, voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: tick, now: () => (clock += 1000), show: s => { if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    await run.start()
    expect(said).toContain(MEAN_SURE)
    expect(said).toContain('это значит, хорошо')
    expect(said).not.toContain(HIDE[0]) // продолжение репетиции: предупреждения уже не будет
  })
  it('закрыт после продолжения: ничего с переводом не звучит', async () => {
    const lesson = lessonOf({ lesson: MIKAFE_LESSON }), said = []
    const voice = { say: async t => { said.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
    let clock = 0, run = null
    run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, resume: { step: 2, picks: {} }, tr: { isOpen: () => false, hide() {} }, voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: tick, now: () => (clock += 1000), show: s => { if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    await run.start()
    expect(said.filter(t => /^(это значит|это переводится как|по-русски это)/.test(t))).toEqual([])
  })
  it('кнопка и экран привязаны к трём частям реплики: none → appear (экран полупрозрачный) → morph (перевод закрыт) → icon → экран возвращается', async () => {
    const { states, said } = await play(true)
    const modes = states.map(s => s.trMode).filter((m, i, a) => m !== a[i - 1])
    expect(modes).toEqual(['none', 'appear', 'morph', 'icon'])
    expect(states.find(s => s.trMode === 'appear')).toMatchObject({ dim: true })
    expect(states.find(s => s.trMode === 'appear').top?.text).toBe('Sure!')
    expect(states.filter(s => s.trMode === 'none').every(s => !s.dim)).toBe(true)
    expect(said.filter(t => HIDE.includes(t))).toEqual(HIDE)
    const hello = states.filter(s => s.top?.text === 'Hi! Welcome to Mikafe.')
    expect(hello.at(-1).top.ru).toBe('Привет! Добро пожаловать в Микафе.')
    expect(states.find(s => s.top?.hidden).top.ruAll).toBe('')
  })
  it('третья фраза: сначала звучит её перевод, потом три реплики объяснения; перевод закрывается только после третьей (с началом морфинга)', async () => {
    const { said, openAt } = await play(true)
    const means = said.map((t, i) => [t, i]).filter(([t]) => /^это (значит|переводится как)/.test(t))
    expect(means.length).toBe(5) // фразы 1, 2 и 3 и пилюли шагов 1 и 2
    expect(said.indexOf(MEAN_SURE)).toBeGreaterThan(-1)
    expect(said.indexOf(MEAN_SURE)).toBeLessThan(said.indexOf(HIDE[0])) // перевод третьей — ДО объяснения
    expect(means.every(([, i]) => i < said.indexOf(HIDE[0]))).toBe(true)
    expect(said.indexOf(HIDE[1])).toBe(said.indexOf(HIDE[0]) + 1) // три реплики подряд
    expect(said.indexOf(HIDE[2])).toBe(said.indexOf(HIDE[0]) + 2)
    for (const t of HIDE) expect(openAt[t]).toBe(true) // всё объяснение перевод ещё открыт
  })
  it('кнопка появляется прямо перед третьей репликой («на эту кнопку»), морфинг после неё, затемнение снимается после морфинга', async () => {
    const { states } = await play(true)
    const hide = states.filter(s => s.trMode === 'appear')
    expect(hide.length).toBeGreaterThan(0)
    expect(hide.every(s => s.dim)).toBe(true)
    const morph = states.find(s => s.trMode === 'morph'), icon = states.find(s => s.trMode === 'icon')
    expect(morph.dim).toBe(true)
    expect(icon.dim).toBe(false)
  })
  it('пока звучат первые две реплики объяснения, кнопки и затемнения нет', async () => {
    const lesson = lessonOf({ lesson: MIKAFE_LESSON }), seen = {}
    let clock = 0, run = null, last = null
    const voice = { say: async t => { seen[t] = { mode: last.trMode, dim: last.dim }; await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
    run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, hideTr: lesson.hideTr, tr: { isOpen: () => true, hide() {} }, voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: tick, now: () => (clock += 1000), show: s => { last = s; if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    await run.start()
    expect([seen[HIDE[0]], seen[HIDE[1]]]).toEqual([{ mode: 'none', dim: false }, { mode: 'none', dim: false }])
    expect(seen[HIDE[2]]).toEqual({ mode: 'appear', dim: true })
  })
  it('фраза, оставшаяся следующему шагу и повторённая тем же текстом («Cheese or pepperoni?»), стоит на месте: без ухода и повторного въезда', async () => {
    const { states } = await play(true)
    const text = 'Cheese or pepperoni?'
    const first = states.findIndex(s => s.top?.text === text && !s.top.hidden)
    let last = first
    while (states[last + 1]?.top?.text === text) last += 1
    const stay = states.slice(first, last + 1)
    expect(new Set(stay.map(s => s.topBelt)).size).toBe(1)
    expect(stay.some(s => s.oldTop?.text === text && !s.oldTop.hidden)).toBe(false)
    expect(stay.at(-1).top.ruAll).toBe('Сырную или пепперони?')
  })
  it('до третьей фразы кнопки нет ни в каком виде (режим none); после продолжения — сразу кружок', async () => {
    const { states } = await play(true)
    const third = states.findIndex(s => s.trMode !== 'none')
    expect(states.slice(0, third).every(s => s.trMode === 'none')).toBe(true)
    const r = await play(true, { step: 2, picks: {} })
    expect(r.states[0].trMode).toBe('icon')
  })
})
