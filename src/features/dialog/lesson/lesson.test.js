import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats, lessonVoiceLines, lessonKey, pillMean } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'
import { createLessonHear, wordsOf } from './lessonHear.js'
import { createLessonVoice } from './lessonVoice.js'
import { splitKey } from './keyPhrase.js'
import { collectVoiceLines, voiceKey } from '../dialogVoice.js'
const dialog = { lesson: MIKAFE_LESSON, turns: [] }
const tick = () => new Promise(r => setTimeout(r, 0))

function rig({ off = false, onShow = () => {}, now = null } = {}) {
  let clock = 0
  const said = [], states = []
  const voice = { say: async t => { said.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  const hearLog = []
  const out = { said, states, hearLog }
  const hear = { arm: (p, i) => { hearLog.push(['arm', i]); if (i >= 0) out.armedBeforeEar ??= !states.at(-1)?.pills.some(x => x.s === 'lit ear') }, mute: on => hearLog.push(['mute', on]), stop() {}, isOff: () => off }
  const lesson = lessonOf(dialog)
  const run = createLessonRun({ beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, voice, hear, sleep: tick, now: now ?? (() => (clock += 1000)), show: s => { states.push(s); onShow(s, run) } })
  return Object.assign(out, { run, lesson })
}

describe('сценарий урока', () => {
  it('двенадцать шагов (пять — про «I am trying to»), одна волна: пример Пита только в первых двух шагах, порядок долей шага', () => {
    const l = lessonOf(dialog)
    expect(l.steps.map(s => s.id)).toEqual(['hello', 'order', 'size', 'sorry', 'taste', 'cake', 'frame', 'reason', 'refuse', 'drink', 'salad', 'bye'])
    const b = lessonBeats(l)
    expect(b.some(x => x.t === 'quick' || x.t === 'fork')).toBe(false) // второго прохода и развилки нет (владелец 2026-12-18)
    expect(b.filter(x => x.t === 'demo').map(x => x.step)).toEqual(['hello', 'order'])
    expect(b.filter(x => x.t === 'you').map(x => x.demo)).toEqual([0, 0, ...Array(10).fill(-1)])
    expect(b.at(-2)).toMatchObject({ t: 'say', text: 'всё, можно идти. пошли за пиццей' })
    expect(lessonOf({ lesson: { ...dialog.lesson, outro: '', quick: { outro: 'старое прощание' } } }).outro).toBe('старое прощание') // сохранённый урок прежнего вида
    const first = b.slice(1, 10).map(x => x.t)
    expect(first).toEqual(['say', 'ask', 'mean', 'pills', 'say', 'demo', 'say', 'you', 'leave'])
    expect(b.at(-1).t).toBe('end')
    const drink = b.filter(x => x.step === 'drink').map(x => x.t)
    expect(drink).not.toContain('demo') // solo: без примера Пита
    expect(b.filter(x => x.t === 'pills').flatMap(x => x.pills).filter(p => p.en.includes("I'm trying to")).length).toBeGreaterThanOrEqual(9)
    const frame = b.filter(x => x.step === 'frame' || (x.t === 'say' && x.text.includes("I'm trying to"))).map(x => x.t)
    expect(frame.slice(0, 2)).toEqual(['ask', 'say']) // фраза, которую Пит называет сам, встаёт на экран ДО его слов
  })
  it('правило: Пит произносит английскую фразу в подводке или после ответа — она в этот момент на экране (ask.silent с этой фразой)', () => {
    for (const s of lessonOf(dialog).steps) for (const t of [...s.bridge, ...s.after]) {
      if (!/[A-Za-z]{2,}/.test(t)) continue
      expect(s.ask?.silent, `шаг ${s.id}: «${t}»`).toBe(true)
      expect(t).toContain(s.ask.text.replace(/[….]+$/, ''))
    }
  })
  it('мелочи сценария', () => {
    const b = lessonBeats(lessonOf(dialog))
    expect(b.filter(x => x.t === 'say').map(x => x.text)).toContain('мне нужны обе, это both, пополам') // без примера Пита его просьба звучит словами
    expect(pillMean({ ru: 'привет' }, 1)).toBe('это переводится как, привет')
  })
  it('нет шагов — урока нет', () => { expect(lessonOf({})).toBeNull(); expect(lessonOf({ lesson: { steps: [{ pills: [] }] } })).toBeNull() })
  it('озвучка: фразы кафе в уроке — под своим ключом, голосом Пита, и попадают в общий список', () => {
    const lines = lessonVoiceLines(dialog)
    expect(lines.every(l => l.who === 'pit')).toBe(true)
    const hi = lines.find(l => l.text === 'Hi! Welcome to Mikafe.')
    expect(hi.key).toBe(lessonKey('Hi! Welcome to Mikafe.'))
    expect(hi.key).not.toBe(voiceKey('Hi! Welcome to Mikafe.'))
    expect(lines.some(l => l.text === 'Slowly, please')).toBe(true)
    expect(lines.some(l => l.text === 'сначала нажми на пилюлю, потом произнеси её')).toBe(true)
    expect(lines.filter(l => l.text === 'Cheese or pepperoni?')).toHaveLength(1)
    expect(lines.some(l => l.text === 'попробуй сказать')).toBe(true) // зачин Пита после касания пилюли
    expect(collectVoiceLines(dialog).filter(l => l.key.startsWith('урок:')).length).toBe(lines.length)
  })
})

describe('ход урока', () => {
  it('слуха нет: касание пилюли — Пит повторяет и ответ принят; урок доходит до конца с выбором ученика', async () => {
    const r = rig({ off: true, onShow: (s, run) => { if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    const res = await r.run.start()
    expect(res.done).toBe(true)
    expect(res.picks).toMatchObject({ hello: 'Hi', cake: 'Yes, please', reason: "I'm trying to save money" })
    expect(r.said.at(-1)).toBe('всё, можно идти. пошли за пиццей')
    expect(r.states.at(-1).of).toBe(12)
    expect(r.states.at(-1).dots).toEqual(Array(12).fill(2))
    expect(r.said.filter(t => t === 'Hi! Welcome to Mikafe.')).toHaveLength(1) // одна волна
    expect(r.said.filter(t => t === 'Hi')).toHaveLength(1) // пример Пита — самый неформальный ответ шага
    expect(r.said.filter(t => t === 'Large, please')).toHaveLength(0) // с третьего шага Пит свой пример не показывает
  })
  it('пилюлю, которую Пит сам показал в этом шаге, после касания он не повторяет: микрофон сразу', async () => {
    let step = 0
    const r = rig({ onShow: (s, run) => {
      if (s.phase !== 'you' || !s.pills.length) return
      if (s.picked < 0 && step === 0) { step = 1; r.mark = r.said.length; queueMicrotask(() => run.tap(0)) } // «Hi» — пример Пита в первом шаге
      else if (step === 1 && s.pills[0]?.s === 'lit ear') { step = 2; expect(r.said.length).toBe(r.mark); queueMicrotask(() => run.stop()) }
    } })
    await r.run.start()
    expect(step).toBe(2)
    expect(r.states.some(s => s.pills[0]?.s === 'lit')).toBe(false) // «заряжания» под голос Пита не было
  })
  it('со слухом: касание → Пит говорит фразу → слушаем только её; слова заливают, фраза — принята', async () => {
    let step = 0
    const r = rig({ onShow: (s, run) => {
      if (step === 2 && s.lane === 'out') { step = 3; expect(s.old.length).toBe(3); expect(s.pills).toEqual([]) } // засчитано — пилюли уезжают сразу, не ждут следующего шага
      if (s.phase !== 'you' || !s.pills.length) return
      if (s.picked < 0 && step === 0) { step = 1; queueMicrotask(() => run.tap(1)) }
      else if (step === 1 && s.pills[1]?.s === 'lit ear') { step = 2; queueMicrotask(() => { run.heard.word(1, false); expect(run.state().pills[1].fill).toBe(1); run.heard.phrase(1) }) }
      else if (step === 3 && s.phase === 'you' && s.picked < 0) { step = 4; queueMicrotask(() => run.stop()) }
    } })
    const res = await r.run.start()
    expect(res.done).toBe(false)
    expect(step).toBe(4)
    expect(res.picks.hello).toBe('Hello')
    expect(r.hearLog).toContainEqual(['arm', 1])
    expect(r.said.filter(t => t === 'Hello')).toHaveLength(1) // повтор по касанию: эту пилюлю Пит не показывал
    expect(r.said[r.said.lastIndexOf('Hello') - 1]).toBe('попробуй сказать') // после касания: «попробуй сказать» + фраза
    const lit = r.states.findIndex(s => s.pills[1]?.s === 'lit'), ear = r.states.findIndex(s => s.pills[1]?.s === 'lit ear')
    expect(lit).toBeGreaterThan(-1); expect(ear).toBeGreaterThan(lit) // сначала пилюля «заряжается» (говорит Пит), потом сигнал «говори»
    expect(r.hearLog.findIndex(x => x[0] === 'arm' && x[1] === 1)).toBeGreaterThan(-1)
    expect(r.armedBeforeEar).toBe(true) // слух принимает раньше сигнала: кто начал говорить чуть раньше, того уже слышат
  })
  it('говорит, не выбрав пилюлю, — Пит просит сначала выбрать', async () => {
    let did = false
    const r = rig({ onShow: (s, run) => { if (s.phase === 'you' && s.picked < 0 && !did) { did = true; queueMicrotask(async () => { run.heard.stray(0); await tick(); await tick(); run.stop() }) } } })
    await r.run.start()
    expect(r.said).toContain('сначала нажми на пилюлю, потом произнеси её')
  })
  it('пример Пита: пилюля фиолетовая, на «теперь ты» возвращается в обычный вид', async () => {
    const r = rig({ onShow: (s, run) => { if (s.phase === 'you') queueMicrotask(() => run.stop()) } })
    await r.run.start()
    expect(r.states.some(s => s.pills[0]?.s === 'demo done' && s.pills[0].fill === 1)).toBe(true)
    const you = r.states.find(s => s.phase === 'you')
    expect(you.pills.every(p => p.s === '' && p.fill === 0)).toBe(true)
  })
})

describe('продолжение после выхода', () => {
  it('resume: пройденные шаги не повторяются, точки и ответы на месте, урок доходит до конца', async () => {
    const lesson = lessonOf(dialog), said = [], states = []
    const voice = { say: async t => { said.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
    const hear = { arm() {}, mute() {}, stop() {}, isOff: () => true }
    let run = null
    run = createLessonRun({ beats: lessonBeats(lesson), tries: lesson.tries, resume: { step: 3, picks: { hello: 'Hi', order: 'A pizza, please', size: 'Large, please' } }, voice, hear, sleep: tick, now: (() => { let c = 0; return () => (c += 1000) })(), show: s => { states.push(s); if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0)) } })
    const res = await run.start()
    expect(res.done).toBe(true)
    expect(states[0].dots.slice(0, 4)).toEqual([2, 2, 2, 0])
    expect(said).not.toContain('Hi! Welcome to Mikafe.')
    expect(said).not.toContain('What can I get you?')
    expect(res.picks).toMatchObject({ hello: 'Hi', size: 'Large, please' })
    expect(Object.keys(res.picks)).toHaveLength(12)
    expect(states.at(-1).dots).toEqual(Array(12).fill(2))
  })
})

describe('слух и голос урока', () => {
  it('слушает выбранную пилюлю; без выбора — сообщает «говорит, не выбрав»; при Пите молчит', () => {
    let h = null
    const got = []
    const hear = createLessonHear({ listen: o => { h = o; return { setPhrases: p => { h.phrases = p }, reset() {}, stop() {} } }, onWord: i => got.push(['w', i]), onPhrase: i => got.push(['p', i]), onStray: i => got.push(['s', i]) })
    hear.arm([{ en: 'Hi' }, { en: 'Large, please' }], -1)
    expect(h.phrases.map(p => p.words)).toEqual([['hi'], ['large', 'please']])
    h.onWord({ phraseKey: 'p0', index: 0, draft: false })
    expect(got).toEqual([]) // Пит ещё говорит
    hear.mute(false)
    h.onWord({ phraseKey: 'p0', index: 0, draft: false })
    hear.arm([{ en: 'Hi' }, { en: 'Large, please' }], 1)
    expect(h.phrases).toHaveLength(1)
    h.onWord({ phraseKey: 'p1', index: 0, draft: false }); h.onPhrase({ phraseKey: 'p1' })
    expect(got).toEqual([['s', 0], ['w', 0], ['p', 1]])
    expect(wordsOf("I'm trying to save money")).toEqual(["i'm", 'trying', 'to', 'save', 'money'])
  })
  it('нет озвучки — реплика «звучит» время чтения и кончается сама; stop обрывает', async () => {
    let t = 0, tickFn = null
    const mouth = []
    const v = createLessonVoice({ voice: {}, onMouth: m => mouth.push(m), now: () => t, setTick: fn => { tickFn = fn; return 1 }, clearTick: () => { tickFn = null } })
    const p = v.say('привет')
    await tick()
    expect(v.speaking()).toBe(true)
    t = 5000; tickFn()
    expect(await p).toBe(true)
    expect(mouth.at(-1)).toBeNull()
    const q = v.say('ещё'); await tick(); v.stop()
    expect(await q).toBe(false)
  })
  it('округлый рот: на «о» слова рот получает код E, на остальных буквах кода нет (владелец 2026-12-23)', async () => {
    let tickFn = null
    const mouth = []
    const el = { currentTime: 0, pause() {}, play: () => Promise.resolve(), addEventListener() {}, removeEventListener() {} }
    const voice = { [lessonKey('no cat')]: { url: 'u', duration: 2, words: [{ word: 'no', start: 0, end: 1 }, { word: 'cat', start: 1, end: 2 }] } }
    const v = createLessonVoice({ voice, getEl: () => el, sound: { wait: async () => {}, prepare: () => 'audio' }, envOf: () => null, onMouth: (lv, code) => mouth.push([lv > 0, code]), now: () => 0, setTick: fn => { tickFn = fn; return 1 }, clearTick() {} })
    v.say('no cat'); await tick(); await tick(); await tick()
    el.currentTime = 0.7; tickFn()
    expect(mouth.at(-1)).toEqual([true, 'E'])
    el.currentTime = 1.5; tickFn()
    expect(mouth.at(-1)).toEqual([true, null])
    v.stop()
  })
})

describe('защита от частых касаний', () => {
  const pick = (r, i) => r.run.state().pills[i]
  async function until(r, fn) { for (let n = 0; n < 400 && !fn(r.run.state()); n += 1) await tick() }
  it('повторные касания внутри офсета и по уже выбранной пилюле игнорируются, перезапуска фразы нет', async () => {
    let t = 0
    const r = rig({ now: () => t })
    const res = r.run.start()
    await until(r, s => s.phase === 'you' && s.picked < 0 && s.pills.length)
    expect(r.run.tap(1)).toBe(true)
    const spoken = r.said.length
    expect(r.run.tap(1)).toBe(false) // тот же миг
    expect(r.run.tap(0)).toBe(false) // другая пилюля, но офсет не вышел
    t += 300
    expect(r.run.tap(0)).toBe(false)
    t += 500 // 800 мс от принятого: офсет вышел, но пилюля 1 выбрана и Пит ещё её произносит
    await until(r, s => s.pills[1].s === 'lit')
    expect(r.run.state().pills[1].s).toBe('lit')
    expect(r.run.tap(1)).toBe(false)
    expect(r.said.slice(spoken).filter(x => x === pick(r, 1).en).length).toBeLessThanOrEqual(1)
    expect(r.run.tap(9)).toBe(false)
    r.run.stop()
    await res
  })
  it('после офсета касание другой пилюли принимается', async () => {
    let t = 0
    const r = rig({ now: () => t })
    const res = r.run.start()
    await until(r, s => s.phase === 'you' && s.picked < 0 && s.pills.length)
    expect(r.run.tap(0)).toBe(true)
    t += 701
    expect(r.run.tap(1)).toBe(true)
    expect(r.run.state().picked).toBe(1)
    r.run.stop()
    await res
  })
})

describe('ключевая фраза в уроке', () => {
  it('образец «Микафе» несёт ключ, урок без поля — пустой ключ', () => {
    expect(lessonOf(dialog).key).toBe("I'm trying to")
    expect(lessonOf({ lesson: { ...MIKAFE_LESSON, key: undefined } }).key).toBe('')
  })
  it('ключ реально встречается в пилюлях образца', () => {
    const l = lessonOf(dialog)
    expect(l.steps.flatMap(s => s.pills).filter(p => splitKey(p.en, l.key).some(c => c.key)).length).toBeGreaterThanOrEqual(9)
  })
})

describe('фраза сверху уезжает с пилюлями', () => {
  it('когда пилюли первого прохода уезжают, прошлая фраза сверху уезжает в oldTop; keep оставляет её', async () => {
    const r = rig({ off: true, onShow: (s, run) => { if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(s.fork ? 1 : 0)) } })
    await r.run.start()
    const gone = r.states.find(s => s.oldTop && !s.pills.length)
    expect(gone?.oldTop?.text).toBeTruthy()
    expect(gone.top).toBe(null)
    expect(r.states.at(-1).oldTop).toBe(null)
  })
})
