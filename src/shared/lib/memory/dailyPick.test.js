import { describe, it, expect } from 'vitest'
import { pickToday, dailyCardBudget, cardsForStep, cardsShownToday, gameWordWasDue } from './dailyPick.js'

const TODAY = '2026-09-24'
const m = (word, step, due_on) => ({ word, step, due_on })

describe('dailyCardBudget', () => {
  it('минуты → карточки, неизвестное значение → как 5 минут', () => {
    expect(dailyCardBudget(5)).toBe(8)
    expect(dailyCardBudget(10)).toBe(14)
    expect(dailyCardBudget(15)).toBe(20)
    expect(dailyCardBudget(undefined)).toBe(8)
  })
})

describe('cardsForStep', () => {
  it('слабому 2 карточки, крепкому 1', () => {
    expect(cardsForStep(1)).toBe(2)
    expect(cardsForStep(2)).toBe(2)
    expect(cardsForStep(3)).toBe(1)
    expect(cardsForStep(5)).toBe(1)
  })
})

describe('pickToday', () => {
  it('берёт только созревшие слова', () => {
    const res = pickToday([m('to', 1, TODAY), m('please', 1, '2026-09-25')], { today: TODAY, budget: 8 })
    expect(res.map(r => r.word)).toEqual(['to'])
  })

  it('сначала слабые, среди равных — дольше ждущие', () => {
    const res = pickToday([
      m('strong', 4, '2026-09-01'),
      m('weakNew', 1, '2026-09-23'),
      m('weakOld', 1, '2026-09-10'),
    ], { today: TODAY, budget: 20 })
    expect(res.map(r => r.word)).toEqual(['weakOld', 'weakNew', 'strong'])
  })

  it('не превышает бюджет карточек; остаток — не долг, просто не взят', () => {
    const mem = ['a', 'b', 'c', 'd', 'e'].map(w => m(w, 1, TODAY))
    const res = pickToday(mem, { today: TODAY, budget: 8 })
    expect(res.reduce((s, r) => s + r.cards, 0)).toBe(8)
    expect(res).toHaveLength(4)
  })

  it('последнему слову урезает карточки под остаток бюджета', () => {
    const res = pickToday([m('a', 1, TODAY), m('b', 1, TODAY)], { today: TODAY, budget: 3 })
    expect(res).toEqual([{ word: 'a', step: 1, cards: 2 }, { word: 'b', step: 1, cards: 1 }])
  })

  it('слово без колоды пропускается', () => {
    const res = pickToday([m('a', 1, TODAY), m('b', 1, TODAY)], {
      today: TODAY, budget: 8, canReview: w => w !== 'a',
    })
    expect(res.map(r => r.word)).toEqual(['b'])
  })

  it('пустая память и нулевой бюджет → пусто', () => {
    expect(pickToday([], { today: TODAY, budget: 8 })).toEqual([])
    expect(pickToday([m('a', 1, TODAY)], { today: TODAY, budget: 0 })).toEqual([])
  })
})

describe('cardsShownToday — игра «Встряхни память» и бюджет дня (решение владельца 2026-12-28)', () => {
  const at = `${TODAY}T10:00:00`
  const game = (extra = {}) => ({ source: 'game', word: 'w', outcome: 'good', step_before: 1, step_after: 1, applied: false, created_at: at, ...extra })
  it('сыграл игру словами не в срок → бюджет не изменился', () => {
    const reviews = [game({ word: 'a' }), game({ word: 'b', outcome: 'hard', step_before: 4 }), game({ word: 'c', events: { acc: 100, due: false } })]
    expect(cardsShownToday(reviews, TODAY)).toBe(0)
    const mem = ['x', 'y', 'z', 'q'].map(w => m(w, 1, TODAY))
    const before = pickToday(mem, { today: TODAY, budget: dailyCardBudget(5) - cardsShownToday([], TODAY) })
    const after = pickToday(mem, { today: TODAY, budget: dailyCardBudget(5) - cardsShownToday(reviews, TODAY) })
    expect(after).toEqual(before) // «Повторить» не исчезает и не худеет
  })
  it('слово «пора», закрытое игрой, тратит бюджет как его карточки', () => {
    expect(cardsShownToday([game({ applied: true, step_after: 2 })], TODAY)).toBe(2)               // слабое, шаг сдвинут
    expect(cardsShownToday([game({ outcome: 'hard', applied: true, step_before: 4 })], TODAY)).toBe(1) // крепкое
    expect(cardsShownToday([game({ outcome: 'again', applied: true, events: { due: true } })], TODAY)).toBe(2) // «не вспомнил» в срок — по пометке сервера
  })
  it('«не вспомнил» без пометки срока бюджет не тратит (по журналу срок не узнать); пометка сервера главнее журнала', () => {
    expect(cardsShownToday([game({ outcome: 'again', applied: true })], TODAY)).toBe(0)
    expect(cardsShownToday([game({ applied: true, events: { due: false } })], TODAY)).toBe(0)
    expect(gameWordWasDue(game({ applied: false, events: { due: true } }))).toBe(true)
    expect(gameWordWasDue(game({ events: [{ cardId: 'a' }] }))).toBe(false) // events-массив — не пометка
  })
  it('после игры остаются слова «пора» в бюджете: игра закрыла два слова из пяти — три остаются к повтору', () => {
    const mem = ['a', 'b', 'c'].map(w => m(w, 3, TODAY)) // два других слова игра уже сдвинула в будущее
    const reviews = [game({ word: 'd', step_before: 3, applied: true }), game({ word: 'e', step_before: 3, applied: true }), game({ word: 'f', step_before: 1 })]
    const left = dailyCardBudget(5) - cardsShownToday(reviews, TODAY)
    expect(left).toBe(6)
    expect(pickToday(mem, { today: TODAY, budget: left }).map(r => r.word)).toEqual(['a', 'b', 'c'])
  })
  it('карточки и лента считаются по-прежнему', () => {
    const reviews = [{ source: 'review', created_at: at, events: [{ cardId: 'a' }, { cardId: 'a' }, { cardId: 'b' }] }, { source: 'feed', created_at: at, events: [] }, { source: 'feed_catch', created_at: at }]
    expect(cardsShownToday(reviews, TODAY)).toBe(3)
  })
})
