// Репетиция с Питом без интерфейса: настоящий ход (lesson/lessonRun.js) с подставными голосом, слухом и часами. Время идёт только по команде водителя — пауз нет, тест быстрый.
import { createLessonRun } from '../lesson/lessonRun.js'
import { lessonBeats } from '../lesson/lessonScript.js'

const tick = () => new Promise(r => globalThis.setImmediate(r))

export function rehearsal(lesson, { resume = null, off = false, open = true, onSay = null } = {}) {
  let clock = 0, seq = 0, closed = !open
  const timers = new Map(), said = [], states = []
  const voice = { say: async t => { said.push(t); onSay?.(said.length); await null; return true }, stop() {}, warm() {}, hitOf: () => null, speaking: () => false }
  const hear = { arm() {}, mute() {}, stop() {}, hold() {}, isOff: () => off }
  const run = createLessonRun({
    beats: lessonBeats(lesson), noTap: lesson.noTap, tries: lesson.tries, idle: lesson.idle, hideTr: lesson.hideTr, resume, voice, hear,
    tr: { isOpen: () => !closed, hide: () => { closed = true } },
    sleep: ms => { clock += ms; return Promise.resolve() }, now: () => clock,
    setTimer: (fn, ms) => { timers.set(++seq, { fn, at: clock + ms }); return seq }, clearTimer: id => timers.delete(id),
    show: s => states.push(s),
  })
  /** Следующий по времени таймер (отсчёт простоя, ожидание слуха) */
  const elapse = () => {
    const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
    if (!next) return false
    timers.delete(next[0]); clock = Math.max(clock, next[1].at); next[1].fn()
    return true
  }
  /** Ведёт урок: act(state, run, api) зовётся, пока идёт ход ученика; false от него — ждать таймера. Возвращает итог start() или null (застрял) */
  async function drive(act) {
    let result = null, over = false
    run.start().then(r => { result = r; over = true })
    for (let i = 0; i < 4000 && !over; i++) {
      for (let k = 0; k < 40 && !over; k++) await tick()
      if (over) break
      const s = run.state()
      if (s.phase === 'you' && act(s, run, { elapse, pass: ms => { clock += ms } }) !== false) continue
      elapse()
    }
    return result
  }
  return { run, drive, said, states, elapse, pass: ms => { clock += ms } }
}

/** Ученик отвечает верно: касание пилюли, дождался «говори», сказал фразу */
export function answer(pick = () => 0) {
  return (s, run, api) => {
    if (!s.pills.length) return false
    if (s.picked < 0) { api.pass(800); run.tap(pick(s) % s.pills.length); return true }
    if (s.pills[s.picked]?.s === 'lit ear') { run.heard.phrase(s.picked); return true }
    return false
  }
}

/** Что обязано держаться на любом прохождении */
export function beltChecks(states) {
  const bad = []
  let prev = null
  const order = ['none', 'appear', 'morph', 'icon']
  for (const s of states) {
    if (prev) {
      if (s.belt !== prev.belt) {
        if (s.belt !== prev.belt + 1) bad.push(`лента прыгнула ${prev.belt}→${s.belt}`)
        if (!s.old.length && !s.pills.length && !s.oldTop && (s.top?.text ?? '') === (prev.top?.text ?? '')) bad.push(`пустой ход ленты ${s.belt} (шаг ${s.at})`)
      }
      if (s.dots.some((d, i) => d < prev.dots[i])) bad.push(`точка шага погасла (шаг ${s.at})`)
      if (s.at < prev.at) bad.push(`шаг пошёл назад ${prev.at}→${s.at}`)
      if (order.indexOf(s.trMode) < order.indexOf(prev.trMode)) bad.push(`кнопка перевода откатилась ${prev.trMode}→${s.trMode}`)
      if (s.dim && s.trMode === 'icon') bad.push('экран остался бледным после кнопки перевода')
    }
    prev = s
  }
  return [...new Set(bad)]
}

/** Номера шагов в порядке, в котором ученика спрашивали (каждый вход в «ты») */
export const asked = states => states.reduce((out, s, i) => (s.phase === 'you' && states[i - 1]?.phase !== 'you' ? [...out, s.at] : out), [])
/** Сколько шагов засчитано в последнем состоянии с точками (то, что экран кладёт в чекпойнт: PitLesson onStep) */
export const answered = s => (s?.dots ?? []).filter(d => d === 2).length
