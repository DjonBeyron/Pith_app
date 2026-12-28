import { describe, it, expect } from 'vitest'
import * as E from './finalLessonEdit.js'
import { lessonOf } from '../lesson/lessonScript.js'
import { validateDialog } from '../engine/dialogModel.js'
import { MIKAFE_PARTS as P } from '../engine/mikafeParts.js'

const L = () => E.lessonDraft(P)
const step = (l, id) => l.steps.find(s => s.id === id)

describe('редактор репетиции: круговой путь', () => {
  it('образец «Микафе»: открыть и записать без правок — dialog.lesson тот же', () => {
    const r = E.applyLesson(P, E.lessonDraft(P))
    expect(r.problems).toEqual([])
    expect(r.dialog.lesson).toEqual(P.lesson)
    expect(r.dialog).toEqual(P)
    expect(E.lessonDraft(P)).not.toBe(P.lesson)
  })
  it('правка и её отмена возвращают исходный урок; нет урока или он битый — пустой черновик', () => {
    let l = E.setStepField(L(), 0, { keep: true }); l = E.setStepField(l, 0, { keep: false })
    l = E.setStepLine(l, 1, 'ask', { rate: 1.2 }); l = E.setStepLine(l, 1, 'ask', { rate: null })
    l = E.setLessonField(l, { outro: '' }); l = E.setLessonField(l, { outro: P.lesson.outro })
    expect(l).toEqual(P.lesson)
    expect(E.lessonDraft({ ...P, lesson: 'abc' })).toEqual({ steps: [] })
    expect(E.lessonDraft({})).toEqual({ steps: [] })
  })
})

describe('редактор репетиции: шаги', () => {
  it('добавить (имя не повторяется), убрать, вверх/вниз, дублировать — исходный урок не меняется', () => {
    const frozen = JSON.stringify(P.lesson)
    const l = E.addStep(L(), 0)
    expect(l.steps.map(s => s.id).slice(0, 3)).toEqual(['hello', 'step', 'order'])
    expect(E.addStep(l).steps.at(-1).id).toBe('step2')
    expect(E.removeStep(l, 1)).toEqual(P.lesson)
    expect(E.moveStep(L(), 0, 1).steps.map(s => s.id).slice(0, 2)).toEqual(['order', 'hello'])
    expect(E.moveStep(L(), 0, -1)).toEqual(P.lesson)
    const d = E.dupStep(L(), 1)
    expect(d.steps.map(s => s.id).slice(1, 3)).toEqual(['order', 'order2'])
    expect({ ...d.steps[2], id: 'order' }).toEqual(P.lesson.steps[1])
    expect(JSON.stringify(P.lesson)).toBe(frozen)
  })
  it('поля шага: пустое убирает поле; ask / reply — по частям, пустой объект убирается', () => {
    let l = E.setStepField(L(), 1, { bridge: E.toLines('первая\n\n вторая '), lead: '', solo: true })
    expect(step(l, 'order')).toMatchObject({ bridge: ['первая', 'вторая'], solo: true })
    expect('lead' in step(l, 'order')).toBe(false)
    l = E.setStepLine(l, 1, 'ask', { silent: true, ru: '' })
    expect(step(l, 'order').ask).toEqual({ text: 'What can I get you?', silent: true })
    l = E.setStepLine(l, 1, 'reply', { text: '', ru: '', mean: '' })
    expect('reply' in step(l, 'order')).toBe(false)
    expect(E.fromLines(['a', 'b'])).toBe('a\nb'); expect(E.fromLines('теперь ты')).toBe('теперь ты')
  })
  it('шаг из реплики сцены: фраза с переводом, пилюли из образцовых ответов хода, ответ собеседника', () => {
    expect(E.stepFromLine(P, 'size')).toEqual({ id: 'size', ask: { text: 'Small or large for you?', ru: 'Вам маленькую или большую?' }, pills: [{ en: 'Large, please', ru: 'большую, пожалуйста' }, { en: 'Small, please', ru: 'маленькую, пожалуйста' }], reply: { text: 'Okay!', ru: 'Хорошо!' } })
    expect(E.stepFromLine(P, 'hello').pills.map(p => p.en)).toEqual(['Hello', 'Hi', 'Hey']) // один ответ — его другие формы
    expect(E.stepFromLine(P, 'order', 1).ask.text).toBe('What would you like today?')
    expect(E.stepFromLine(P, 'nope')).toBeNull()
    expect(E.sceneAsks(P).find(a => a.turn === 'order' && a.n === 1)).toEqual({ text: 'What would you like today?', ru: 'Что вы желаете сегодня?', turn: 'order', label: 'про заказ', n: 1 })
    const l = E.addStep({ steps: [] }, null, E.stepFromLine(P, 'size'))
    expect(E.lessonProblems(P, l).errors).toBe(0)
    expect(lessonOf({ ...P, lesson: l }).steps).toHaveLength(1)
  })
})

describe('редактор репетиции: пилюли и пары', () => {
  it('пример Пита (pick) и реплика «после пилюли» едут за своей пилюлей при перестановке и удалении', () => {
    let l = E.movePill(L(), 2, 1, -1) // size: pick 1 — «Large, please»
    expect(step(l, 'size').pills.map(p => p.en)).toEqual(['Large, please', 'Small, please'])
    expect(step(l, 'size').pick).toBe(0)
    l = E.removePill(L(), 5, 0) // cake: afterPick на «Yes, please»
    expect(step(l, 'cake').pills).toEqual([{ en: 'No, thanks', ru: 'нет, спасибо' }])
    expect('afterPick' in step(l, 'cake')).toBe(false)
    expect(step(l, 'cake').pick).toBe(0)
    l = E.setPill(L(), 5, 0, { en: 'Yes, sure' })
    expect(step(l, 'cake').afterPick).toEqual({ 'Yes, sure': 'а отказаться можно вот так' })
    l = E.setAfterPick(L(), 5, 'No, thanks', 'верно'); expect(step(l, 'cake').afterPick['No, thanks']).toBe('верно')
    expect('afterPick' in step(E.setAfterPick(L(), 5, 'Yes, please', ''), 'cake')).toBe(false)
    expect(step(E.setPick(L(), 0, 2), 'hello').pick).toBe(2)
    expect(step(E.addPill(L(), 0), 'hello').pills).toHaveLength(4)
  })
  it('пары слово — перевод: добавить, поправить, убрать; последняя убранная убирает поле', () => {
    let l = E.addPair(L(), 6); l = E.setPair(l, 6, 1, 0, 'both'); l = E.setPair(l, 6, 1, 1, 'обе')
    expect(step(l, 'frame').pairs).toEqual([["I'm trying to", 'я стараюсь'], ['both', 'обе']])
    l = E.removePair(E.removePair(l, 6, 0), 6, 0)
    expect('pairs' in step(l, 'frame')).toBe(false)
  })
})

describe('редактор репетиции: проверка и запись', () => {
  it('замечания линтера привязаны к шагу; с ошибками в диалог не пишется, с предупреждениями — пишется', () => {
    let l = E.setStepLine(L(), 1, 'ask', { text: 'What do you want?' })
    l = E.setLessonField(l, { key: 'I want to' })
    const pr = E.lessonProblems(P, l)
    expect(Object.keys(pr.steps)).toEqual(['1'])
    expect(pr.steps[1][0].text).toMatch(/нет среди реплик собеседника/)
    expect(pr.general[0].path).toBe('lesson.key')
    expect(pr.errors).toBe(2)
    expect(E.applyLesson(P, l).dialog).toBeNull()
    const w = E.setPill(L(), 0, 0, { ru: '' })
    expect(E.lessonProblems(P, w)).toMatchObject({ errors: 0, all: [{ level: 'warn' }] })
    expect(E.applyLesson(P, w).dialog.lesson.steps[0].pills[0]).toEqual({ en: 'Hi', ru: '' })
  })
  it('урок без шагов убирает репетицию — финал остаётся чистым', () => {
    const d = E.applyLesson(P, { steps: [] }).dialog
    expect('lesson' in d).toBe(false)
    expect(validateDialog(d)).toEqual([])
  })
})
