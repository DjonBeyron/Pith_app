// Мия выбрала за ученика (молчание/мимо): задания не закрыты, разбор и кружок честно это говорят.
import { describe, it, expect } from 'vitest'
import { beginDialog, hear, summarize } from '../engine/dialogDirector.js'
import { outroMessages, OUTRO_VOICE } from './dialogChatText.js'
import { buildStats } from './dialogStats.js'
import { breakfastFinal } from '../data/breakfastFinal.js'

describe('итог, когда всё выбрал собеседник', () => {
  it('«Завтрак» молча: got пуст, вторая звезда не горит, в разборе названы шаги, похвалы за «живую речь» нет', () => {
    const d = breakfastFinal()
    let r = beginDialog(d)
    for (let i = 0; i < 40 && !r.done; i++) r = hear(r.state, d, '')
    expect(r.done).toBe(true)
    const summary = summarize(r.state, d)
    expect(summary.got).toEqual([])
    expect(summary.stars).toMatchObject({ missed: 'tasks', list: [true, false, true] })
    const out = outroMessages({ stats: buildStats(r.state.log, summary, d), summary, dialog: d })
    expect(out.find(m => m.id === 'order').text).toMatch(/решили за тебя.*«Заказать чай»/)
    expect(out.at(-1).lines[0]).toBe(OUTRO_VOICE.unsaid)
  })
})
