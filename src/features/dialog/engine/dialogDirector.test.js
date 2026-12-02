import { describe, it, expect } from 'vitest'
import { beginDialog, hear, askHelp, repeatAsk, summarize } from './dialogDirector.js'
import { MIKAFE } from './mikafeSample.js'

const say = (state, text) => hear(state, MIKAFE, text)
const run = (...answers) => answers.reduce((r, a) => say(r.state, a), beginDialog(MIKAFE, { seed: 0 }))

describe('идеальный проход', () => {
  it('начинает с вопроса Мии и доходит до конца без подсказок', () => {
    const start = beginDialog(MIKAFE)
    expect(start.say[0]).toMatchObject({ who: 'npc', kind: 'ask' })
    expect(start.say[0].text).toMatch(/Mikafe/)
    const end = run('a pizza please', 'large', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", 'thank you')
    expect(end.done).toBe(true)
    const sum = summarize(end.state)
    expect(sum.lights).toMatchObject({ used: 0, clean: true, ticketOk: true })
    expect(sum.targetHits.map(h => [h.role, h.help])).toEqual([['target', 0], ['transfer', 0]])
    expect(sum.note).toBeNull()
  })
  it('реплика Мии после ответа и вопрос следующего хода идут подряд', () => {
    const r = run('a pizza please')
    expect(r.say.map(l => l.kind)).toEqual(['react', 'ask'])
    expect(r.state.turnId).toBe('size')
  })
})

describe('артикль', () => {
  it('пропуск не правится в сцене: Мия повторяет верно, замечание копится на разбор Пита', () => {
    const r = run('pizza please')
    expect(r.say[0]).toMatchObject({ kind: 'recast', text: 'A pizza, sure!' })
    const sum = summarize(r.state)
    expect(sum.note).toEqual({ kind: 'article', word: 'a', count: 1 })
    expect(sum.lights.used).toBe(0)
  })
})

describe('возврат к нужной реплике', () => {
  it('«только сыр» — Мия возвращает к друзьям и остаётся в ходе', () => {
    const r = run('a pizza please', 'large', 'cheese please')
    expect(r.state.turnId).toBe('taste')
    expect(r.say[0].kind).toBe('echo')
    expect(r.say[0].text).toMatch(/Tom/)
  })
  it('«half and half» вместо фразы — Мия подсказывает фразу, второй шанс', () => {
    const r = run('a pizza please', 'large', 'half and half')
    expect(r.state.turnId).toBe('taste')
    expect(r.say[0].text).toMatch(/trying to please both/)
    const done = say(r.state, "I'm trying to please both")
    expect(done.state.turnId).toBe('drink')
  })
  it('неверная форма: сначала «пересказ» Мии, дальше вопрос, потом образец Пита', () => {
    let r = run('a pizza please', 'large', "I'm try to please both")
    expect(r.say[0]).toMatchObject({ kind: 'reprompt', text: expect.stringMatching(/trying to please both/) })
    r = say(r.state, "I'm try to please both")
    expect(r.say[0].kind).toBe('choices')
    r = say(r.state, "I'm try to please both")
    expect(r.say.map(l => l.who)).toContain('coach')
    expect(r.say.find(l => l.kind === 'model').text).toBe("I'm trying to please both")
    expect(r.state.turnId).toBe('drink')
  })
  it('непонятный ответ три раза: переспрос → варианты → образец, огонёк тратится на образец', () => {
    let r = run('a pizza please', 'large')
    r = say(r.state, 'banana')
    r = say(r.state, 'bicycle')
    expect(r.state.turnId).toBe('taste')
    r = say(r.state, 'cloud')
    expect(r.state.turnId).toBe('drink')
    const sum = summarize(r.state)
    expect(sum.lights.used).toBe(1)
    expect(sum.assisted).toEqual([{ turn: 'taste', forced: true }])
  })
  it('ход без эталона фразы (выбор размера): Мия мягко идёт дальше, огонёк не тратится', () => {
    let r = run('a pizza please')
    r = say(r.state, 'banana')
    r = say(r.state, 'bicycle')
    r = say(r.state, 'cloud')
    expect(r.state.turnId).toBe('taste')
    expect(r.say[0]).toMatchObject({ who: 'npc', kind: 'giveup' })
    expect(summarize(r.state).lights.used).toBe(0)
  })
  it('ход с эталоном («a pizza please»): образец от Пита, огонёк тратится', () => {
    let r = beginDialog(MIKAFE)
    for (const w of ['banana', 'bicycle', 'cloud']) r = say(r.state, w)
    expect(r.state.turnId).toBe('size')
    expect(r.say.find(l => l.kind === 'model').text).toBe('a pizza please')
    expect(summarize(r.state).lights.used).toBe(1)
  })
})

describe('тишина и боковые реплики', () => {
  it('первая тишина — бесплатный переспрос, дальше лестница', () => {
    let r = run('a pizza please', 'large')
    r = say(r.state, '')
    expect(r.say[0].kind).toBe('rephrase')
    expect(summarize(r.state).lights.used).toBe(0)
    r = say(r.state, '')
    expect(r.say[0].kind).toBe('reprompt')
  })
  it('«sorry?» — переспросить вопрос, бесплатно', () => {
    const r = run('sorry')
    expect(r.say[0].kind).toBe('rephrase')
    expect(r.state.turnId).toBe('order')
    expect(summarize(r.state).lights.used).toBe(0)
  })
  it('«yes» вне интентов — короткая реакция и тот же вопрос', () => {
    const r = run('a pizza please', 'large', 'yeah')
    expect(r.say.map(l => l.kind)).toEqual(['side', 'rephrase'])
    expect(r.state.turnId).toBe('taste')
  })
  it('«Ещё раз» ничего не стоит', () => {
    const r = repeatAsk(beginDialog(MIKAFE).state, MIKAFE)
    expect(r.say[0].kind).toBe('repeat')
    expect(summarize(r.state).lights.used).toBe(0)
  })
})

describe('подсказки Пита', () => {
  it('три ступени в одном ходу тратят один огонёк; на третьей ход помечен как с образцом', () => {
    let r = run('a pizza please', 'large')
    r = askHelp(r.state, MIKAFE)
    expect(r.say.map(l => l.kind)).toEqual(['tease', 'hint'])
    expect(r.say[1]).toMatchObject({ who: 'coach', text: "I'm trying", level: 1 })
    expect(r.help.costsLight).toBe(true)
    r = askHelp(r.state, MIKAFE)
    expect(r.say[1]).toMatchObject({ text: "I'm trying to please ___", level: 2 })
    expect(r.help.costsLight).toBe(false)
    r = askHelp(r.state, MIKAFE)
    expect(r.say[1]).toMatchObject({ text: "I'm trying to please both", level: 3 })
    const sum = summarize(r.state)
    expect(sum.lights).toMatchObject({ used: 1, left: 2, clean: false, ticketOk: true })
    expect(sum.assisted).toEqual([{ turn: 'taste', forced: false }])
  })
  it('голосом «Pit help» то же самое, что кнопка', () => {
    const r = run('a pizza please', 'large', 'Pit help')
    expect(r.help.level).toBe(1)
    expect(r.say[1].text).toBe("I'm trying")
    expect(r.state.turnId).toBe('taste')
  })
  it('помощь после ответа на цель записывает уровень в targetHits', () => {
    let r = run('a pizza please', 'large', 'Pit help')
    r = say(r.state, "I'm trying to please both")
    expect(summarize(r.state).targetHits[0]).toEqual({ turn: 'taste', role: 'target', help: 1 })
  })
  it('больше трёх огоньков — билет не выдаётся', () => {
    let r = beginDialog(MIKAFE)
    for (const a of ['a pizza please', 'large', "I'm trying to please both", 'cola']) {
      r = askHelp(r.state, MIKAFE)
      r = say(r.state, a)
    }
    const sum = summarize(r.state)
    expect(sum.lights.used).toBe(4)
    expect(sum.lights.ticketOk).toBe(false)
  })
  it('ход без эталона: помощь — варианты ответа, не пустая подсказка', () => {
    let r = run('a pizza please')
    r = askHelp(r.state, MIKAFE)
    expect(r.say.map(l => l.kind)).toEqual(['tease', 'choices'])
    expect(r.say[0].text).not.toMatch(/start with/i) // подбадривание, а не «начни с…» без продолжения
  })
})

describe('ветки по сцене', () => {
  it('«нет без причины» → «почему нет?» → причина', () => {
    let r = run('a pizza please', 'large', "I'm trying to please both", 'juice', 'no thanks')
    expect(r.state.turnId).toBe('why')
    r = say(r.state, "I'm trying to eat healthy")
    expect(r.state.turnId).toBe('bill')
  })
  it('допродажи доводят до большого чека, а чек ведёт к «I\'m trying to save money»', () => {
    let r = run('a pizza please', 'large', "I'm trying to please both", 'juice', 'yes please')
    expect(r.state.turnId).toBe('more')
    r = say(r.state, 'ice cream please')
    expect(r.state.turnId).toBe('bigbill')
    r = say(r.state, "I'm trying to save money")
    expect(r.state.turnId).toBe('bill')
    expect(summarize(r.state).targetHits.map(h => h.role)).toEqual(['target', 'transfer'])
  })
  it('состояние — чистый JSON и не мутируется', () => {
    const a = beginDialog(MIKAFE)
    const frozen = JSON.stringify(a.state)
    say(a.state, 'a pizza please')
    expect(JSON.stringify(a.state)).toBe(frozen)
    expect(JSON.parse(frozen)).toEqual(a.state)
  })
  it('после конца диалога ответы ничего не меняют', () => {
    const end = run('a pizza please', 'large', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", 'thank you')
    const again = say(end.state, 'hello')
    expect(again.done).toBe(true)
    expect(again.say).toEqual([])
  })
})
