import { describe, it, expect } from 'vitest'
import { lintOwn, FILL } from './dialogLintOwn.js'
import { MIKAFE_PARTS as A } from './mikafeParts.js'
import { MIKAFE_TEXTS, MIKAFE_ORDER, MIKAFE_OUTRO } from './mikafeData.js'
import { breakfastFinal } from '../data/breakfastFinal.js'
import { setWish, setWishOrder, wishOrder } from '../canvas/finalMetaEdit.js'

const B = breakfastFinal()
const paths = (d, opts) => lintOwn(d, opts).map(p => `${p.level}:${p.path}`)

describe('линтер независимости финала', () => {
  it('образец и заполненный свой финал чисты', () => {
    expect(lintOwn(A)).toEqual([])
    expect(lintOwn(B)).toEqual([])
  })
  it('id: занятый — ошибка; id образца при своих ходах — предупреждение', () => {
    expect(paths(B, { takenIds: ['cafe-breakfast'] })).toEqual(['error:id'])
    expect(paths({ ...B, id: A.id })).toEqual(['warn:id'])
    expect(paths(A, { takenIds: ['cafe-breakfast'] })).toEqual([])
  })
  it('предмет в конце: у своего финала без scene.pickup — ошибка, у копии образца — нет', () => {
    expect(paths({ ...B, scene: { ...B.scene, pickup: undefined } })).toEqual(['error:scene.pickup'])
    expect(paths({ ...A, scene: { ...A.scene, pickup: undefined } })).toEqual([])
  })
  it('тексты образца в своём финале и вывеска MIKAFE — предупреждения', () => {
    const d = { ...B, texts: { ...B.texts, hello: MIKAFE_TEXTS.hello }, outro: { ...B.outro, wishDone: MIKAFE_OUTRO.wishDone }, wish: { ...B.wish, doneExtra: MIKAFE_ORDER.doneExtra }, lesson: A.lesson, scene: { ...B.scene, names: { place: { sign: 'MIKAFE' } } } }
    expect(paths(d)).toEqual(['warn:texts.hello', 'warn:outro.wishDone', 'warn:wish.doneExtra', 'warn:lesson', 'warn:scene.names.place.sign'])
  })
  it('заглушка каркаса и ход без подписи', () => {
    expect(paths({ ...B, title: `${FILL}: название` })).toEqual(['error:title'])
    expect(paths({ ...B, turns: B.turns.map((t, i) => (i ? t : { ...t, label: '' })) })).toEqual(['warn:turns[0].label'])
  })
  it('разбор принесённого ссылается только на ответы сцены', () => {
    const d = { ...B, wish: { misses: [{ unless: ['ghost'], cases: [{ got: 'cola', text: 'x' }, { got: 'sugar', text: '' }] }, { cases: [] }], item: { name: '', after: [{ got: ['pizza'], text: 'y' }] } } }
    expect(paths(d)).toEqual(['error:wish.misses[0].unless', 'error:wish.misses[0].cases[0].got', 'error:wish.misses[0].cases[1].text', 'error:wish.misses[1].cases', 'error:wish.item.name', 'error:wish.item.after[0].got'])
  })
})

describe('разбор принесённого в панели «Сцена»', () => {
  it('записывается без ошибок, с ошибкой — нет; пустой текст убирает разбор, список ответов остаётся', () => {
    const ok = setWishOrder(B, JSON.stringify({ misses: [{ cases: [{ got: 'sugar', text: 'он сладкий' }] }], item: { name: 'чай' } }))
    expect(ok.error).toBe(null)
    expect(wishOrder(ok.dialog)).toEqual({ misses: [{ cases: [{ got: 'sugar', text: 'он сладкий' }] }], item: { name: 'чай' } })
    expect(ok.dialog.wish.intents).toEqual(['nosugar'])
    expect(setWishOrder(B, '{ "misses": [{ "cases": [{ "got": "cola", "text": "x" }] }] }').dialog).toBe(null)
    expect(setWishOrder(B, '{ oops').error).toMatch(/JSON не читается/)
    expect(setWishOrder(B, '{ "intents": [] }').error).toMatch(/Лишние поля/)
    expect(setWishOrder(B, '').dialog.wish).toEqual({ intents: ['nosugar'] })
  })
  it('пустой список ответов не стирает разбор принесённого', () => {
    expect(setWish(B, []).wish).toEqual({ misses: B.wish.misses, item: B.wish.item })
    expect(setWish({ ...B, wish: { intents: ['tea'] } }, []).wish).toBeUndefined()
  })
})
