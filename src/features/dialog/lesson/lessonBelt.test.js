import { describe, it, expect } from 'vitest'
import { MIKAFE_LESSON } from './mikafeLesson.js'
import { lessonOf, lessonBeats } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'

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
  it('два хода не идут вокруг одной реплики: ответ уезжает тем же ходом, что привозит следующую фразу', async () => {
    const { log, moves } = await play()
    // «только увезти» бывает один раз — в самом конце разговора
    const bare = moves.filter(m => !m.in && !m.top)
    expect(bare.length).toBeLessThanOrEqual(1)
    if (bare.length) expect(moves.at(-1)).toBe(bare[0])
    const from = log.indexOf('поздоровались, теперь к делу. тебя спросят, что принести')
    const prev = log.slice(0, from).findLast(x => typeof x === 'object')
    expect(prev.in).toBe(3) // до реплики ничего не уезжало: последний ход — приезд ответов «Hi / Hello / Hey»
    expect(log.slice(from).find(x => typeof x === 'object')).toEqual({ out: 3, in: 0, oldTop: 'Hi! Welcome to Mikafe.', top: 'What can I get you?' })
  })
  it('шаг «ответ → реакция Пита → следующая фраза»: три хода (реплика бариста, следующий вопрос, ответы)', async () => {
    const { log } = await play()
    const at = t => log.indexOf(t)
    const moves = log.slice(at('твоя очередь')).filter(x => typeof x === 'object').slice(0, 3)
    expect(moves.map(m => [m.out, m.in, m.top])).toEqual([[2, 0, 'Sure!'], [0, 0, 'Small or large for you?'], [0, 2, 'Small or large for you?']])
  })
})
