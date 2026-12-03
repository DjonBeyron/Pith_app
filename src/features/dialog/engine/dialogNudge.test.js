import { describe, it, expect } from 'vitest'
import { nudgeText } from './dialogNudge.js'
import { starsInfo } from './dialogStars.js'
import { beginDialog, hear, askHelp, summarize } from './dialogDirector.js'
import { MIKAFE_EASY as D } from './mikafeEasy.js'
import { validateDialog } from './dialogModel.js'

const play = answers => answers.reduce((r, t) => hear(r.state, D, t), beginDialog(D))
const turn = id => D.turns.find(t => t.id === id)

describe('«Микафе» для новичка', () => {
  it('проверка чиста; вопрос Мии — последняя фраза не длиннее пяти слов', () => {
    expect(validateDialog(D)).toEqual([])
    for (const t of D.turns) expect(t.ask[0].text.split(/[.!?]\s*/).filter(Boolean).at(-1).split(/\s+/).length).toBeLessThanOrEqual(5)
  })
  it('молча сцена доходит до конца: тупиков нет', () => {
    let r = beginDialog(D)
    for (let i = 0; i < 40 && !r.done; i++) r = hear(r.state, D, '')
    expect(r.done).toBe(true)
  })
})

describe('тихая подсказка Пита после первой заминки', () => {
  it('текст: варианты ответа, начало целевой фразы, рамка переноса', () => {
    expect(nudgeText(turn('size'))).toBe('скажи: large или small')
    expect(nudgeText(turn('both'))).toBe("начни так: I'm trying…")
    expect(nudgeText(turn('why'))).toBe("начни так: i'm trying to …")
    expect(nudgeText({ nudge: 'скажи hi', intents: [] })).toBe('скажи hi')
  })
  it('приходит один раз на ход, после реплики Мии, бесплатно и без звука', () => {
    const r = play(['hi', ''])
    expect(r.say.map(l => `${l.who}/${l.kind}`)).toEqual(['npc/rephrase', 'coach/nudge'])
    expect(r.say[1]).toMatchObject({ silent: true, text: 'скажи: a pizza please или yes' })
    expect(r.state.lights).toEqual([])
    expect(hear(r.state, D, 'banana').say.some(l => l.kind === 'nudge')).toBe(false)
  })
  it('на ходе с целевой фразой подсказка — первая ступень: «Пит, помоги» после неё даёт вторую', () => {
    const r = play(['hi', 'yes', 'large', 'both', ''])
    expect(r.say.at(-1).text).toBe("начни так: I'm trying…")
    expect(askHelp(r.state, D).help.level).toBe(2)
  })
})

describe('звёзды загораются за самостоятельные ответы', () => {
  it('первый понятый ответ, целевая фраза, перенос', () => {
    expect(starsInfo(beginDialog(D).state, D).count).toBe(0)
    expect(starsInfo(play(['hi']).state, D).list).toEqual([true, false, false])
    const end = play(['hi', 'yes', 'large', 'both', "i'm trying to please both", "no thanks i'm trying to save money", 'thank you'])
    expect(end.done).toBe(true)
    expect(summarize(end.state, D).stars).toEqual({ list: [true, true, true], count: 3, total: 3 })
  })
  it('готовый образец Пита (три неудачи) звезду за фразу не даёт; тихая подсказка — не отнимает', () => {
    const model = play(['hi', 'yes', 'large', 'both', 'banana', 'banana', 'banana'])
    expect(starsInfo(model.state, D).list[1]).toBe(false)
    const nudged = play(['hi', 'yes', 'large', 'both', '', "i'm trying to please both"])
    expect(starsInfo(nudged.state, D).list[1]).toBe(true)
  })
})
