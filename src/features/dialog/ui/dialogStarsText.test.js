import { describe, it, expect } from 'vitest'
import { starsText } from './dialogStarsText.js'
import { starsInfo } from '../engine/dialogStars.js'
import { MIKAFE_PARTS as D } from '../engine/mikafeParts.js'
import { MAX_LEVEL } from '../engine/dialogHints.js'

const of = ({ log = [{ kind: 'intent' }], targetHits = [] }) => { const s = { log, targetHits, done: true }; return { stars: starsInfo(s, D), targetHits } }
const self = role => ({ role, help: 0 })

describe('starsText: сколько звёзд и почему', () => {
  it('три', () => {
    expect(starsText(of({ targetHits: [self('target'), self('transfer')] }), D)).toBe('Все три звезды: за ответ, который Мия поняла, за «both» без подсказок, за «I\'m trying to» без подсказок.')
  })
  it('две: чего не хватило — не прозвучало', () => {
    expect(starsText(of({ targetHits: [self('target')] }), D)).toBe('Две звезды из трёх: за ответ, который Мия поняла, за «both» без подсказок. Не хватило: «I\'m trying to» пока не прозвучало.')
  })
  it('одна: фраза только по образцу — звезда не загорается, и это названо', () => {
    expect(starsText(of({ targetHits: [{ role: 'target', help: MAX_LEVEL }] }), D)).toBe('Одна звезда из трёх: за ответ, который Мия поняла. Не хватило: «both» только по моему образцу; «I\'m trying to» пока не прозвучало.')
  })
  it('с намёком (не весь образец) звезда есть, и это не названо «без подсказок»', () => {
    expect(starsText(of({ targetHits: [{ role: 'target', help: 1 }] }), D)).toContain('за «both» с намёком, но не по готовому образцу')
  })
  it('ноль и без родовых форм', () => {
    const t = starsText(of({ log: [] }), D)
    expect(t).toMatch(/^Звёзд пока нет\. Не хватило: понятного Мии ответа/)
    expect(t).not.toMatch(/(сказал|понял|услышал)а? /)
    expect(starsText({}, D)).toBe('')
  })
})
