import { describe, it, expect } from 'vitest'
import { starsText, starsRow } from './dialogStarsText.js'
import { starsInfo, HINTS_ALLOWED } from '../engine/dialogStars.js'
import { MIKAFE_PARTS as D } from '../engine/mikafeParts.js'

const GOOD = ['hi', 'pizza', 'large', 'both']
const of = ({ done = true, tasks = true, alone = true, got = null } = {}) => ({ stars: starsInfo({ done, got: got ?? (tasks ? GOOD : ['pizza', 'small']), sampled: alone ? ['size'] : ['size', 'both'], assisted: [] }, D) })
const say = (o, d = D) => starsText(of(o), d)

describe('starsInfo: дошёл — принёс — сам', () => {
  it('все 8 комбинаций: без первой звезды остальные не даются', () => {
    for (const done of [true, false]) for (const tasks of [true, false]) for (const alone of [true, false]) {
      expect(of({ done, tasks, alone }).stars.list).toEqual([done, done && tasks, done && alone])
    }
  })
  it('лишняя покупка отнимает вторую, заказанное по списку — нет', () => {
    expect(of({ got: [...GOOD, 'dessert-yes'] }).stars).toMatchObject({ list: [true, false, true], missed: 'extras' })
    expect(of({ got: ['pizza', 'large', 'half-yes'] }).stars.list).toEqual([true, true, true])
  })
  it('подсказки: пилюли и образец Пита, ход считается один раз; допускается HINTS_ALLOWED', () => {
    const at = (sampled, assisted = []) => starsInfo({ done: true, got: GOOD, sampled, assisted }, D)
    expect(HINTS_ALLOWED).toBe(1)
    expect(at(['size', 'size'], [{ turn: 'size', forced: true }])).toMatchObject({ hints: 1, list: [true, true, true] })
    expect(at(['size'], [{ turn: 'both', forced: true }]).list[2]).toBe(false)
    expect(at([], [{ turn: 'both', forced: false }]).hints).toBe(0)
  })
  it('без списка заданий вторая звезда — за главную фразу', () => {
    const d = { turns: [{ intents: [{ target: true }] }] }
    expect(starsInfo({ done: true }, d).list).toEqual([true, false, true])
    expect(starsInfo({ done: true, targetHits: [{ role: 'target', help: 0 }] }, d).list).toEqual([true, true, true])
    expect(starsInfo({ done: true }, { turns: [] }).count).toBe(3)
  })
})

describe('starsText: звёзды по номерам и почему', () => {
  it('ряд', () => expect(starsRow([true, false, true])).toBe('⭐☆⭐'))
  it('три', () => expect(say()).toBe('⭐⭐⭐ Все три! Разговор до конца, всё как я просил и всего с одной подсказкой'))
  it('подсказки', () => expect(say({ alone: false })).toBe('⭐⭐☆ Две из трёх: всё как я просил, а вот подсказок пока многовато, в следующий раз попробуй без них'))
  it('заказ не тот', () => expect(say({ tasks: false })).toBe('⭐☆⭐ Две из трёх: почти без подсказок получилось, а вот заказ не совсем тот'))
  it('лишнее', () => expect(say({ got: [...GOOD, 'cola'].concat('drink-yes') })).toBe('⭐☆⭐ Две из трёх: почти без подсказок получилось, а вот в заказе есть лишнее'))
  it('одна', () => expect(say({ tasks: false, alone: false })).toBe('⭐☆☆ Одна из трёх: до конца разговор дошёл, а вот заказ не совсем тот и подсказок пока многовато'))
  it('не дошёл', () => expect(say({ done: false })).toBe('☆☆☆ Пока без звёзд: разговор с Мией не дошёл до конца, попробуем ещё раз'))
  it('нет звёзд в итоге; без родовых форм', () => {
    expect(starsText({}, D)).toBe('')
    for (const tasks of [true, false]) for (const alone of [true, false]) expect(say({ tasks, alone })).not.toMatch(/(сказал|услышал|справил)/)
  })
})
