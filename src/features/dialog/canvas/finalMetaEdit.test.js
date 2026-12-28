import { describe, it, expect } from 'vitest'
import { patchId, patchTarget, patchBriefStep, addBriefStep, removeBriefStep, setWish, setLesson, listOf, listText, answerIds } from './finalMetaEdit.js'
import { validateDialog } from '../engine/dialogModel.js'
import { lessonOf } from '../lesson/lessonScript.js'
import { MIKAFE_PARTS as P } from '../engine/mikafeParts.js'

describe('панель «Сцена»: правка обвязки финала', () => {
  it('id: приводится к латинице-цифрам-дефису; пустой и прежний — без изменений', () => {
    expect(patchId(P, 'Cafe Pizza_2').id).toBe('cafe-pizza-2')
    expect(patchId(P, '  ')).toBe(P)
    expect(patchId(P, P.id)).toBe(P)
    expect(P.id).toBe('mikafe-pizza')
  })
  it('части фразы и слова модуля: список пишется, пустой убирает поле', () => {
    expect(listOf(" I'm trying to , both,")).toEqual(["I'm trying to", 'both'])
    expect(listText(P.target.parts)).toBe("I'm trying to, both")
    expect(patchTarget(P, { parts: ['both'] }).target).toEqual({ ...P.target, parts: ['both'] })
    expect('parts' in patchTarget(P, { parts: [] }).target).toBe(false)
    expect(patchTarget(P, { words: ['pizza'] }).target.parts).toEqual(P.target.parts)
  })
  it('шаги просьбы: текст и ответы шага правятся, прочие поля шага (take, fail) остаются; пустой список убирает steps', () => {
    const d = patchBriefStep(P, 1, { ru: 'Взять большую', got: 'large, small' })
    expect(d.scene.brief.steps[1]).toEqual({ ru: 'Взять большую', got: ['large', 'small'], fail: ['small'] })
    expect(d.scene.brief.steps[3]).toEqual({ ru: 'Забрать заказ', take: true })
    expect(P.scene.brief.steps[1].got).toEqual(['large'])
    const more = addBriefStep(P)
    expect(more.scene.brief.steps).toHaveLength(5)
    expect(validateDialog(more).map(p => p.path)).toEqual(['scene.brief.steps[4]']) // новый шаг ещё ничем не закрывается — линтер скажет
    let none = P
    for (let i = 0; i < 4; i++) none = removeBriefStep(none, 0)
    expect('steps' in none.scene.brief).toBe(false)
    expect(none.scene.brief.ru).toBe(P.scene.brief.ru)
  })
  it('просьба Пита: список ответов; пусто — списка нет, а подробный разбор заказа остаётся; подсказка знает ответы сцены', () => {
    expect(setWish(P, ['both']).wish).toEqual({ ...P.wish, intents: ['both'] })
    expect(setWish(P, []).wish).toEqual({ misses: P.wish.misses, item: P.wish.item, doneExtra: P.wish.doneExtra })
    expect('wish' in setWish({ ...P, wish: { intents: ['both'] } }, [])).toBe(false)
    expect(answerIds(P).find(a => a.id === 'large')).toEqual({ id: 'large', turn: 'size', label: 'Large, please' })
    expect(answerIds(P).some(a => a.id === 'dessert-no')).toBe(false) // ответ-возврат шаг не закрывает
  })
  it('репетиция JSON-ом: объект целиком или только шаги; битый JSON и ошибки линтера не записываются; пусто — репетиции нет', () => {
    const steps = P.lesson.steps.slice(0, 2)
    const a = setLesson(P, JSON.stringify(steps))
    expect(a.error).toBeNull()
    expect(a.dialog.lesson.steps).toEqual(steps)
    expect(a.dialog.lesson.key).toBe(P.lesson.key) // прислали только шаги — остальное осталось
    expect(lessonOf(a.dialog).steps).toHaveLength(2)
    expect(setLesson(P, JSON.stringify({ key: "I'm trying to", steps })).dialog.lesson).toEqual({ key: "I'm trying to", steps })
    expect(setLesson(P, '{ steps: ').error).toMatch(/JSON не читается/)
    const bad = setLesson(P, JSON.stringify({ steps: [{ id: 'x', ask: { text: 'Hi! Welcome to Mikafe.' }, pills: [] }] }))
    expect(bad.dialog).toBeNull()
    expect(bad.error).toMatch(/не записана — ошибок: 1/)
    expect(bad.problems[0].text).toMatch(/нет пилюль/)
    expect(setLesson(P, '[]').dialog).toBeNull()
    expect('lesson' in setLesson(P, ' ').dialog).toBe(false)
  })
})
