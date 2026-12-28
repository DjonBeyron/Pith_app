import { describe, it, expect } from 'vitest'
import { orderText } from './dialogOrderText.js'
import { MIKAFE_PARTS as D } from '../engine/mikafeParts.js'

const say = got => orderText({ got }, D, { done: D.outro.wishDone, missed: D.outro.wishMissed })

describe('orderText: что ученик принёс', () => {
  it('всё как просил — рад', () => {
    for (const two of ['both', 'both-too', 'half-yes']) expect(say(['pizza', 'large', two])).toBe('Ура, большая пицца с двумя начинками, всё как я просил! Спасибо тебе 🍕')
  })
  it('маленькая', () => expect(say(['pizza', 'small', 'both'])).toBe('Спасибо за пиццу 🍕 Только пицца маленькая, а я хотел большую, эх.'))
  it('одна начинка', () => {
    expect(say(['pizza', 'large', 'cheese', 'half-no'])).toMatch(/только сыр, а я мечтал о двух начинках/)
    expect(say(['pizza', 'large', 'pepperoni', 'half-no'])).toMatch(/только пепперони/)
    expect(say(['pizza', 'large', 'half-no'])).toMatch(/одна начинка/)
  })
  it('маленькая и одна начинка', () => expect(say(['pizza', 'small', 'cheese'])).toMatch(/большую и в ней только сыр/))
  it('лишнее — перечислено, по-доброму', () => {
    expect(say(['pizza', 'large', 'both', 'dessert-yes', 'coffee-yes'])).toBe('Спасибо, большая пицца с двумя начинками на месте 🍕 А торт и кофе — это уже сверх моей просьбы. Ну ладно, зато согласие прозвучало на английском')
    expect(say(['pizza', 'small', 'both', 'salad-yes'])).toMatch(/эх\. А салат — это уже сверх/)
  })
  it('без родовых форм к ученику', () => expect(say(['pizza', 'small', 'cheese', 'dessert-yes'])).not.toMatch(/(принёс|взял|купил)а? /))
  it('другой диалог — по его просьбе; просить нечего — молчим', () => {
    const d = { id: 'x', wish: { intents: ['ok'] } }, wish = { done: 'всё так', missed: 'не так' }
    expect(orderText({ got: ['ok'] }, d, wish)).toBe('всё так')
    expect(orderText({ got: [] }, d, wish)).toBe('не так')
    expect(orderText({ got: [] }, { id: 'x' }, wish)).toBe('')
  })
})
