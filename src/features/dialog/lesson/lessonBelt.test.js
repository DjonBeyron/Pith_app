import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { createLessonRun, DONE_MS } from './lessonRun.js'

const tick = () => new Promise(r => setTimeout(r, 0))

// Весь урок: ход ленты = рост st.belt; said — реплики Пита вперемешку с ходами
async function play() {
  const lesson = lessonOf({ lesson: MIKAFE_LESSON }), log = [], moves = []
  let run = null, belt = 0, clock = 0
  const voice = { say: async t => { log.push(t); await tick(); return true }, stop() {}, hitOf: () => null, speaking: () => false }
  run = createLessonRun({ beats: lessonBeats(lesson), tries: [], voice, hear: { arm() {}, mute() {}, stop() {}, isOff: () => true }, sleep: tick, now: () => (clock += 1000), show: s => {
    if (s.belt !== belt) { belt = s.belt; const m = { out: s.old.length, in: s.pills.length, oldTop: s.oldTop?.text ?? null, top: s.top?.text ?? null }; moves.push(m); log.push(m) }
    if (s.phase === 'you' && s.picked < 0 && s.pills.length) queueMicrotask(() => run.tap(0))
  } })
  await run.start()
  return { log, moves }
}

describe('ходы ленты', () => {
  it('пустых ходов нет: каждый что-то увозит или привозит', async () => {
    const { moves } = await play()
    for (const m of moves) expect(m.out || m.in || m.oldTop !== m.top).toBeTruthy()
  })
  it('после реакции Пита лента не поднимается второй раз: сказанное уезжает сразу, следующая фраза проявляется на месте', async () => {
    const { log, moves } = await play()
    const from = log.indexOf('поздоровались, теперь к делу. тебя спросят, что принести')
    expect(log[from - 1]).toEqual({ out: 3, in: 0, oldTop: 'Hi! Welcome to Mikafe.', top: null }) // ход — ДО реплики Пита
    expect(log.slice(from).find(x => typeof x === 'object')).toMatchObject({ out: 0, in: 2, top: 'What can I get you?' }) // следующий ход уже привозит ответы
    expect(moves.filter(m => !m.in && !m.out && !m.oldTop)).toHaveLength(1) // пустым экраном лента едет один раз — первая фраза разговора
  })
  it('нет слов Пита между ответом и репликой бариста — один ход: увозит ответ и привозит «Sure!»', async () => {
    const { log } = await play()
    const moves = log.slice(log.indexOf('твоя очередь')).filter(x => typeof x === 'object').slice(0, 3)
    expect(moves.map(m => [m.out, m.in, m.top])).toEqual([[2, 0, 'Sure!'], [0, 0, 'Small or large for you?'], [0, 2, 'Small or large for you?']])
  })
  it('лента идёт через короткую выдержку после засчитанного ответа, не дожидаясь реплики Пита', async () => {
    expect(DONE_MS).toBeGreaterThanOrEqual(450)
    expect(DONE_MS).toBeLessThanOrEqual(600)
    const { log } = await play()
    const at = log.indexOf('а отказаться можно вот так')
    expect(log[at - 1]).toMatchObject({ out: 2, in: 0 })
  })
})
