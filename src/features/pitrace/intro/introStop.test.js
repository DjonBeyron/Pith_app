import { describe, it, expect } from 'vitest'
import { introStopAt, stepsOf, stepEnds, introStopTracker } from './introStop.js'
import { heardPass, PASS_CAP, PASS_PHRASES } from './introPass.js'
import { introOutcome } from './introOutcome.js'
import { introPlan } from './introPlan.js'
import { LADDER_LEVELS, LADDER_MAX, normalizeLadderSetting, stepOf, levelLabel } from './introLadder.js'
import { MAX_INTRO_WORDS } from '../../rehearsal/rehearsalPlan.js'
import { catchWords } from '../raceWords.js'
import { createKit } from '../raceStageKit.js'
import { catchStages } from '../raceStagesCatch.js'
import { decoysOf, trioCtx, trioStep } from '../raceTapTrio.js'
import { createStudentGame, stepStudent } from '../../player/modules/rotate-phone/wordLaneStudent.js'

// Усиление диагностики игры-знакомства (владелец 2026-12-31): ступень «с нуля» перед A1, ответ «не знаю», ранняя остановка.
const L15 = LADDER_LEVELS.flatMap(l => [l, l, l]) // 15 слов: по три на ступень
const known = s => [...s].map(c => (c === '1' ? true : c === '0' ? false : null)) // '110 000' → [true, true, false, …]
const at = (s, levels = L15) => introStopAt(levels, known(s.replace(/\s/g, '')))

describe('ранняя остановка (introStopAt)', () => {
  it('ступени и их последние слова', () => {
    expect(stepsOf(L15).map(s => [s.level, s.from, s.to])).toEqual([['A0', 0, 2], ['A1', 3, 5], ['A2', 6, 8], ['B1', 9, 11], ['B2', 12, 14]])
    expect(stepEnds(L15).map((v, i) => (v ? i : null)).filter(v => v != null)).toEqual([2, 5, 8, 11, 14])
  })
  it('всё знает — играет до конца; ступень ещё не сыграна — решения нет', () => {
    expect(at('111 111 111 111 111')).toBeNull(); expect(at('111 111 111 111 000')).toBeNull() // последняя ступень остановкой не считается
    expect(at('00')).toBeNull(); expect(at('000 0')).toBe(2)
  })
  it('«с нуля»: не знает ни одного из трёх — стоп сразу после ступени; знает хоть одно — идёт на A1', () => {
    expect(at('000')).toBe(2); expect(at('100')).toBeNull(); expect(at('010 ')).toBeNull()
  })
  it('новичок: на «с нуля» + A1 не знает 4 из 6 и больше — стоп после A1; 3 из 6 — играет дальше', () => {
    expect(at('100 100')).toBe(5); expect(at('110 000')).toBe(5); expect(at('100 110')).toBeNull(); expect(at('111 000')).toBeNull(); expect(at('110 100')).toBeNull()
  })
  it('две ступени подряд не взяты (знает ≤ 1 из 3) — стоп: B2 не мучаем тех, кто не прошёл A2 и B1', () => {
    expect(at('111 111 100 010')).toBe(11); expect(at('111 111 000 000')).toBe(11)
    expect(at('111 111 100 110')).toBeNull() // одна невзятая — играет дальше
    expect(at('111 100 100')).toBe(8) // A1 и A2 не взяты
  })
  it('знает через ступень: «с нуля» да, A1 нет, A2 да — игра идёт дальше (уровень решит правило «подряд»)', () => expect(at('111 000 111 111')).toBeNull())
  it('угадал одно слово A2 при проваленной A1 — две невзятые подряд, стоп после A2', () => expect(at('111 000 010')).toBe(8))
  it('сохранённая лесенка без «с нуля» работает: только правило двух ступеней подряд', () => {
    const old = ['A1', 'A1', 'A1', 'A2', 'A2', 'A2', 'B1', 'B1', 'B1', 'B2', 'B2', 'B2']
    expect(at('000', old)).toBeNull(); expect(at('000 100', old)).toBe(5); expect(at('111 111 111 111', old)).toBeNull()
  })
  it('счёт по ходу игры: ошибка до зачёта — «не знает»; «пора заканчивать» приходит один раз', () => {
    const step = { introLevels: L15 }, t = introStopTracker(step), ev = (type, idx) => ({ type, rep: { idx } })
    expect(t.feed([ev('claim', 0), ev('miss', 1), ev('claim', 1)])).toBe(false) // второе слово — с ошибкой
    expect(t.feed([ev('fail', 2)])).toBe(false) // 1 из 3 на «с нуля» — идём на A1
    expect(t.feed([ev('fail', 3), ev('fail', 4)])).toBe(false)
    expect(introStopTracker(step).feed([ev('claim', 5)])).toBe(true) // после паузы счёт не потерян: 4 из 6 не знает — стоп
    expect(t.feed([])).toBe(false)
  })
})

describe('«не знаю»', () => {
  it('голосом: фраза в итоге распознавания — где угодно; в черновике — только когда это весь текст', () => {
    for (const p of PASS_PHRASES) expect(heardPass(p)).toBe(true)
    expect(heardPass('ну не знаю', true)).toBe(true); expect(heardPass('[unk] не помню', true)).toBe(true); expect(heardPass('Не знаю', false)).toBe(true)
    expect(heardPass('ну не знаю', false)).toBe(false); expect(heardPass('знаю', true)).toBe(false); expect(heardPass('', true)).toBe(false); expect(heardPass('недальше', true)).toBe(false)
  })
  it('пальцами: в знакомстве один из трёх вариантов — «не знаю» (такая же пилюля), в обычной игре его нет', () => {
    const words = ['кошка', 'собака', 'привет', 'вода'].map((translation, i) => ({ text: `w${i}`, translation }))
    const plain = decoysOf({ seed: 's', sid: 'catch', words, i: 0, lane: 0 })
    expect(plain.some(d => d.pass)).toBe(false); expect(plain.map(d => d.cap)).not.toContain(PASS_CAP)
    const intro = decoysOf({ seed: 's', sid: 'catch', words, i: 0, lane: 0, pass: PASS_CAP })
    expect(intro.map(d => d.lane)).toEqual([1, 2]); expect(intro.filter(d => d.pass)).toEqual([expect.objectContaining({ cap: 'не знаю', lane: 2 })]); expect(intro[0].pass).toBeUndefined()
    const stage = { act: 'catch', words, step: { id: 'catch', pass: PASS_PHRASES, reps: words.map((w, i) => ({ lane: i % 3 })) } }
    expect(trioCtx({ seed: 's', words }, stage).pass).toBe(PASS_CAP); expect(trioCtx({ seed: 's', words }, { ...stage, step: { ...stage.step, pass: undefined } }).pass).toBeUndefined()
    const tr = trioStep(stage.step, trioCtx({ seed: 's', words }, stage))
    for (let i = 0; i < words.length; i++) expect(tr.decoys(i).filter(d => d.pass)).toHaveLength(1)
  })
  it('движок: ответ «не знаю» (rep.pass) — слово уходит сразу как «не успел», без промаха; следующее выезжает', () => {
    const step = { id: 's', kind: 'student', labels: [], active: [0, 1, 2], parts: [0, 1], text: 'кошка собака', chunks: ['кошка', 'собака'], reps: [{ parts: [0], lane: 0 }, { parts: [1], lane: 1 }], maxTries: 1, overlap: true, quiet: true, lang: 'ru' }
    const g = createStudentGame({ step, chunks: step.chunks, estMs: () => 400, maxTries: 1 })
    const log = []
    for (let t = 0; t < 600; t += 16) log.push(...stepStudent(g, t))
    expect(log.map(e => e.type)).toEqual(['spawn'])
    g.reps[0].pass = true
    const evs = stepStudent(g, 616)
    expect(evs.map(e => e.type)).toContain('fail'); expect(evs.some(e => e.type === 'miss')).toBe(false); expect(g.reps[0].state).toBe('lost')
    expect(evs.filter(e => e.type === 'spawn').map(e => e.rep.idx)).toEqual([1]); expect(g.reps[1].state).toBe('fly') // следующее слово выехало в тот же кадр
  })
})

describe('лесенка со ступенью «с нуля»', () => {
  const ladder = L15.map((level, i) => ({ text: `word${i}`, translation: `слово${i}`, level, step: stepOf(level), moduleId: null, lessonId: i % 2 ? `l${i}` : null }))
  const first = (hit, miss) => ({ first: [{ hit, miss, ms: 900 }] })
  const resOf = s => ({ weak: [...s.replace(/\s/g, '')].map((c, i) => (c === '-' ? null : { text: ladder[i].text, acc: { pct: c === '1' ? 100 : 0, b: c === '1' ? first(1, 0) : c === 'x' ? first(0, 1) : first(0, 0) } })).filter(Boolean) })
  it('15 слов — потолок лесенки и плана; уровень A0 сохраняется в настройке и подписан «С нуля»; старые настройки читаются как раньше', () => {
    expect(LADDER_MAX).toBe(15); expect(MAX_INTRO_WORDS).toBe(15); expect(LADDER_LEVELS).toEqual(['A0', 'A1', 'A2', 'B1', 'B2']); expect(levelLabel('A0')).toBe('С нуля'); expect(levelLabel('B1')).toBe('B1')
    expect(normalizeLadderSetting({ v: 2, words: [{ word: 'cat', level: 'A0', translation: 'кошка' }, { word: 'meet', level: 'A1' }, { word: 'odd', level: 'C9' }] }).map(w => w.level)).toEqual(['A0', 'A1', 'A1'])
    expect(stepOf('A0')).toBe(0); expect(stepOf('A1')).toBe(1); expect(stepOf('B2')).toBe(4)
    const plan = introPlan(ladder)
    expect(plan.words).toHaveLength(15); expect(plan.introLevels).toEqual(L15)
    expect(catchWords(plan).filter(w => w.gate).map(w => w.idx)).toEqual([2, 5, 8, 11, 14]) // последнее слово ступени ждёт исхода
    expect(catchWords({ ...plan, post: true }).some(w => w.gate)).toBe(false) // игра поста — без ступеней
  })
  it('этап знакомства несёт «не знаю» и ступени, плашка говорит реплику про «не знаю»; игра поста и обычная игра — нет', () => {
    const stagesOf = (plan, ru) => { const kit = createKit({ plan, tap: !!ru.tap }); catchStages(kit, { id: 'catch', title: 'Конвейер слов', words: catchWords(plan) }, ru); return kit.stages }
    const plan = introPlan(ladder)
    const voice = stagesOf(plan, { tap: false, ready: true }), step = voice.find(s => s.sid === 'catch').step
    expect(step.pass).toEqual(PASS_PHRASES); expect(step.introLevels).toEqual(L15); expect(step.reps.filter(r => r.gate)).toHaveLength(5); expect(step.lang).toBe('ru')
    expect(voice.find(s => s.sid === 'catch-ann').line).toBe('intro_pass')
    const tap = stagesOf(plan, { tap: true, ready: false })
    expect(tap.find(s => s.sid === 'catch-ann').line).toBe('intro_pass_tap'); expect(tap.find(s => s.sid === 'catch').step.tapOnly).toBe(true)
    voice.find(s => s.sid === 'catch').demote(); expect(voice.find(s => s.sid === 'catch-ann').line).toBe('intro_pass_tap') // русская модель не включилась — реплика для тапа
    expect(voice.find(s => s.sid === 'catch3').step.pass).toBeUndefined()
    const post = stagesOf({ ...plan, post: true }, { tap: true, ready: false })
    expect(post.find(s => s.sid === 'catch').step.pass).toBeUndefined(); expect(post.find(s => s.sid === 'catch-ann').line).toBeNull(); expect(post.find(s => s.sid === 'catch').step.reps.some(r => r.gate)).toBe(false)
  })
  // Итоговая таблица уровня: ответы по ступеням (с нуля / A1 / A2 / B1 / B2; 1 — знает, 0 — промолчал или «не знаю», x — ошибся, - — слово не выезжало) → уровень
  const TABLE = [
    ['111 111 111 111 111', 'B2', false, 'всё знает'],
    ['111 111 111 111 100', 'B1', false, 'споткнулся на B2'],
    ['111 111 110 100 ---', 'A2', false, 'B1 не взят — остановки нет, игра дошла бы до B2 (здесь её бросили)'],
    ['000 --- --- --- ---', null, true, 'ничего не знает: стоп после «с нуля»'],
    ['100 100 --- --- ---', null, true, 'новичок: 4 из 6 не знает — стоп после A1'],
    ['110 000 --- --- ---', 'A0', true, '«с нуля» взята, A1 нет — стоп, начинаем с A1'],
    ['111 000 111 111 111', 'A0', false, 'знает через ступень: выше невзятой A1 уровень не поднимается'],
    ['111 000 010 --- ---', 'A0', true, 'угадал одно слово A2 при проваленной A1 — стоп, уровень не растёт'],
    ['111 110 0x0 000 ---', 'A1', true, 'A2 и B1 не взяты подряд — B2 не показываем'],
  ]
  it.each(TABLE)('уровень: %s → %s (остановка: %s) — %s', (row, level, stopped) => {
    const passed = new Set(); [...row.replace(/\s/g, '')].forEach((c, i) => { if (c === '0' && i % 2) passed.add(ladder[i].text) }) // часть «не знает» — ответом «не знаю»
    const o = introOutcome(resOf(row), ladder, { tap: false, ru: true, passed })
    expect(o.metrics.level).toBe(level); expect(o.metrics.stopped).toBe(stopped)
    if (stopped) expect(o.metrics.partial).toBe(false)
  })
  it('«не знаю» = не знает: исход unknown, слово идёт в слова для памяти, в сигнале — «нет» с полным весом; слово, выехавшее после остановки, в уровень не идёт', () => {
    const o = introOutcome(resOf('110 000 1-- --- ---'), ladder, { tap: false, ru: true, passed: new Set([ladder[3].text, ladder[4].text]) })
    expect(o.words.slice(3, 6).map(w => w.b)).toEqual(['unknown', 'unknown', 'late']); expect(o.metrics).toMatchObject({ unknown: 2, late: 2, stopped: true, level: 'A0' })
    expect(o.mistakes.map(w => w.word)).toEqual(expect.arrayContaining([ladder[3].text, ladder[4].text]))
    expect(o.words[6].b).toBeNull(); expect(o.words.slice(6).every(w => w.b == null)).toBe(true); expect(o.mistakes.map(w => w.word)).not.toContain(ladder[6].text) // не игралось — не ошибка, в память не идёт
    const lost = introOutcome({ weak: ladder.map((w, i) => ({ text: w.text, acc: { pct: i < 3 ? 100 : 0, b: i < 3 ? first(1, 0) : first(0, 0) } })) }, ladder, { passed: new Set(ladder.slice(3, 6).map(w => w.text)) }) // движок отдал несыгранные слова как «не успел»
    expect(lost.metrics.stopped).toBe(true); expect(lost.mistakes.map(w => w.word).sort()).toEqual(ladder.slice(3, 9).map(w => w.text).sort()); expect(lost.words.filter(w => w.b != null)).toHaveLength(9) // A1 и A2 не взяты подряд — стоп после A2; B1 и B2 не игрались
    expect(o.metrics.taken).toEqual({ A0: true, A1: false }); expect(o.metrics.words).toBe(6) // седьмое слово (A2) успело выехать — в оценку не вошло
    const unk = o.signal.obs.filter(x => x.axis === 'vocab')[3]; expect(unk).toMatchObject({ ok: false, weight: 1, at: 0.2 }); expect(o.signal.obs.filter(x => x.axis === 'vocab')[0].at).toBe(0.1)
    expect(introOutcome(resOf('111 111 111 111 111'), ladder).metrics).toMatchObject({ level: 'B2', stopped: false, partial: false, taken: { A0: true, A1: true, A2: true, B1: true, B2: true } })
  })
})
