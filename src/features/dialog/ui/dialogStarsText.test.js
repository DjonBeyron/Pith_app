import { describe, it, expect } from 'vitest'
import { starsText, starsRow } from './dialogStarsText.js'
import { starsInfo } from '../engine/dialogStars.js'
import { MIKAFE_PARTS as D } from '../engine/mikafeParts.js'
import { MAX_LEVEL } from '../engine/dialogHints.js'

const of = ({ log = [{ kind: 'intent' }], targetHits = [] }) => { const s = { log, targetHits, done: true }; return { stars: starsInfo(s, D), targetHits } }
const self = role => ({ role, help: 0 })
const full = role => ({ role, help: MAX_LEVEL })
const say = o => starsText(of(o), D)

describe('starsText: звёзды смайликами и почему, простыми словами', () => {
  it('ряд звёзд', () => expect([0, 1, 2, 3].map(starsRow)).toEqual(['☆☆☆', '⭐☆☆', '⭐⭐☆', '⭐⭐⭐']))
  it('три', () => expect(say({ targetHits: [self('target'), self('transfer')] })).toBe('⭐⭐⭐ Все три! Мия тебя поняла, а «both» и «I\'m trying to» звучали как надо'))
  it('две: не прозвучало', () => expect(say({ targetHits: [self('target')] })).toBe('⭐⭐☆ Две из трёх. Не хватило «I\'m trying to», в следующий раз вверни это в разговор'))
  it('две: забрала подсказка', () => expect(say({ targetHits: [full('target'), self('transfer')] })).toBe('⭐⭐☆ Две из трёх. Вторую забрала подсказка на «both», в следующий раз попробуй без неё'))
  it('одна', () => expect(say({ targetHits: [full('target')] })).toBe('⭐☆☆ Пока одна из трёх. Мия тебя поняла, а вот «both» без моей подсказки и «I\'m trying to» ещё впереди'))
  it('ноль, нет звёзд в итоге, без родовых форм и канцелярита', () => {
    const t = say({ log: [] })
    expect(t).toMatch(/^☆☆☆ В этот раз без звёзд/)
    expect(t).not.toMatch(/(сказал|услышал)а? |Не хватило:/)
    expect(starsText({}, D)).toBe('')
  })
  it('диалог без переноса', () => {
    const d = { target: { phrase: 'hi' }, turns: [] }
    expect(starsText({ stars: { count: 3, list: [true, true, true] } }, d)).toBe('⭐⭐⭐ Все три! Мия тебя поняла, а «hi» и вся сцена — как надо')
    expect(starsText({ stars: { count: 2, list: [true, true, false] } }, d)).toMatch(/до конца сцены$/)
  })
})
