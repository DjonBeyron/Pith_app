import { describe, it, expect, beforeEach } from 'vitest'
import { setOfferUi, offerStart, resetOffer, DECLINE_MS } from './localTtsOffer.js'

describe('предложение запустить озвучку на ПК', () => {
  beforeEach(resetOffer)
  it('окна нет — сразу отказ, никто не ждёт', async () => { expect(await offerStart()).toBe(false) })
  it('пачка реплик ждёт одно окно; согласие — всем true', async () => {
    let shown = 0, done
    setOfferUi(() => { shown++; return new Promise(r => { done = r }) })
    const a = offerStart(), b = offerStart()
    await Promise.resolve(); done(true)
    expect(await Promise.all([a, b])).toEqual([true, true]); expect(shown).toBe(1)
  })
  it('отказ запоминается на минуту: следующая реплика окно не показывает', async () => {
    let shown = 0
    setOfferUi(() => { shown++; return Promise.resolve(false) })
    expect(await offerStart()).toBe(false); expect(await offerStart()).toBe(false); expect(shown).toBe(1)
    expect(await offerStart(Date.now() + DECLINE_MS + 5)).toBe(false); expect(shown).toBe(2)
  })
})
