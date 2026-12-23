import { describe, it, expect } from 'vitest'
import { EMPTY_HINTS, syncHints } from './dialogHintsState.js'

const A = { id: 'a', cards: [{ text: 'x' }], price: null }
describe('состояние столбика подсказок', () => {
  it('перевод закрыт при каждом новом появлении: повторный показ того же набора и другой набор', () => {
    let k = syncHints(EMPTY_HINTS, { visible: true, ...A })
    expect(k).toMatchObject({ id: 'a', vis: true, trOn: false })
    k = { ...k, trOn: true }
    expect(syncHints(k, { visible: true, ...A }).trOn).toBe(true) // пока показан — перевод остаётся
    k = syncHints(k, { visible: false, ...A })
    expect(k).toMatchObject({ vis: false, trOn: true, id: 'a' }) // скрыт: старые карточки ещё лопаются
    k = syncHints(k, { visible: true, ...A })
    expect(k.trOn).toBe(false)
    k = { ...k, trOn: true }
    expect(syncHints(k, { visible: true, id: 'b', cards: [{ text: 'y' }], price: null })).toMatchObject({ id: 'b', trOn: false })
  })
  it('пустой набор не стирает показанное', () => {
    const k = syncHints(EMPTY_HINTS, { visible: true, ...A })
    expect(syncHints(k, { visible: true, id: '', cards: [], price: null })).toBe(k)
  })
})

describe('перевод подсказок и новая попытка', () => {
  it('те же подсказки на экране, но попытка новая — перевод свёрнут', async () => {
    const { syncHints, EMPTY_HINTS } = await import('./dialogHintsState.js')
    const inp = { visible: true, id: 'a', cards: [{ text: 'Hi', tr: 'привет' }], price: null, round: '1-1' }
    const shown = { ...syncHints(EMPTY_HINTS, inp), trOn: true }
    expect(syncHints(shown, inp).trOn).toBe(true)
    expect(syncHints(shown, { ...inp, round: '2-1' })).toMatchObject({ trOn: false, vis: true, id: 'a' })
  })
})

describe('уходящие подсказки', () => {
  it('перевод был открыт — уходят открытыми, даже если вместе с этим сменилась попытка', () => {
    const inp = { visible: true, ...A, round: '0-1' }
    const open = syncHints(syncHints(EMPTY_HINTS, inp), { ...inp, tr: true })
    expect(open.trOn).toBe(true)
    expect(syncHints(open, { ...inp, visible: false, round: '1-2', tr: false })).toMatchObject({ vis: false, trOn: true })
  })
})
