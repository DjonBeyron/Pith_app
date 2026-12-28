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
    const end = run('a pizza please', 'large', 'both', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", "I'm trying to please both", 'thank you')
    expect(end.done).toBe(true)
    const sum = summarize(end.state)
    expect(sum.lights).toMatchObject({ used: 0, clean: true, ticketOk: true })
    expect(sum.targetHits.map(h => [h.role, h.help])).toEqual([['target', 0], ['transfer', 0], ['target', 0]]) // цель, перенос и возврат к фразе перед счётом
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
    expect(r.say[0]).toMatchObject({ kind: 'recast', text: 'A pizza. Of course.' })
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
  it('«half and half» — естественный ответ принят; дальше вопрос «почему», на который отвечает целевая фраза', () => {
    const r = run('a pizza please', 'large', 'half and half')
    expect(r.state.turnId).toBe('both')
    expect(r.say.map(l => l.kind)).toEqual(['react', 'ask'])
    expect(r.say[1].text).toMatch(/Why not/)
    expect(r.say.some(l => /trying to please both/i.test(l.text))).toBe(false) // Мия цель за ученика не произносит
    const done = say(r.state, "I'm trying to please both")
    expect(done.state.turnId).toBe('drink')
  })
  it('ответ по смыслу, но без фразы («for my friends») — Мия подталкивает началом, фразу не говорит', () => {
    const r = run('a pizza please', 'large', 'both', 'for my friends')
    expect(r.state.turnId).toBe('both')
    expect(r.say[0]).toMatchObject({ kind: 'echo', text: expect.stringMatching(/trying to/) })
    expect(r.say[0].text).not.toMatch(/please both/)
  })
  it('неверная форма: сначала побуждение без ответа, потом пересказ с верной формой, потом образец Пита', () => {
    let r = run('a pizza please', 'large', 'both', "I'm try to please both")
    expect(r.say[0].kind).toBe('prompt')
    expect(r.say[0].text).not.toMatch(/please both/)
    r = say(r.state, "I'm try to please both")
    expect(r.say[0]).toMatchObject({ kind: 'recast', text: expect.stringMatching(/trying to please both/) })
    r = say(r.state, "I'm try to please both")
    expect(r.say.map(l => l.who)).toContain('coach')
    expect(r.say.find(l => l.kind === 'model').text).toBe("I'm trying to please both")
    expect(r.say.some(l => l.who === 'npc')).toBe(true) // видимое: Мия переспрашивает, образец — пилюлей
    expect(r.state).toMatchObject({ turnId: 'both', model: { both: true }, nudged: { both: true } })
    r = say(r.state, '') // молчание после образца ход не двигает
    expect(r.state.turnId).toBe('both')
    r = say(r.state, "I'm trying to please both")
    expect(r.state.turnId).toBe('drink')
    expect(summarize(r.state).assisted).toEqual([{ turn: 'both', forced: true }])
  })
  it('целевой ход, непонятный ответ три раза: переспрос → варианты → образец, огонёк тратится на образец', () => {
    let r = run('a pizza please', 'large', 'both')
    r = say(r.state, 'banana')
    expect(r.say[0].kind).toBe('reprompt')
    r = say(r.state, 'bicycle')
    expect(r.state.turnId).toBe('both')
    r = say(r.state, 'cloud')
    expect(r.state.turnId).toBe('both')
    const sum = summarize(r.state)
    expect(sum.lights.used).toBe(1)
    expect(sum.assisted).toEqual([{ turn: 'both', forced: true }])
  })
  it('обычный ход (размер): переспрос, потом Мия выбирает сама и идёт дальше — без огонька и без образца', () => {
    let r = run('a pizza please')
    r = say(r.state, 'banana')
    expect(r.say[0].kind).toBe('reprompt')
    expect(r.state.turnId).toBe('size')
    r = say(r.state, 'bicycle')
    expect(r.state.turnId).toBe('taste')
    expect(r.say.map(l => l.kind)).toEqual(['softpick', 'react', 'ask'])
    expect(r.say.some(l => l.who === 'coach')).toBe(false)
    const sum = summarize(r.state)
    expect(sum.lights.used).toBe(0)
    expect(sum.soft).toEqual(['size'])
    expect(sum.assisted).toEqual([])
  })
  it('Мия выбирает заданный автором ответ (pickIntent) и говорит свою реплику (pick); непонятый ответ пишется в журнал текстом', () => {
    let r = run('a pizza please', 'large')
    for (const w of ['banana', 'bicycle']) r = say(r.state, w)
    expect(r.state.turnId).toBe('both') // вкус: Мия «угадала» пополам
    expect(r.say[0]).toMatchObject({ kind: 'softpick', text: expect.stringMatching(/Half and half/) })
    expect(r.state.log.filter(l => l.kind === 'none').map(l => l.heard)).toEqual(['banana', 'bicycle'])
    r = run('a pizza please', 'large', 'both', "I'm trying to please both")
    for (const w of ['banana', 'bicycle']) r = say(r.state, w)
    expect(r.state.turnId).toBe('dessert') // напиток: Мия выбрала сок сама
    expect(r.say[0]).toMatchObject({ kind: 'softpick', text: expect.stringMatching(/Juice/) })
  })
})

describe('тишина и боковые реплики', () => {
  it('первая тишина — бесплатный переспрос, дальше лестница', () => {
    let r = run('a pizza please', 'large', 'both')
    r = say(r.state, '')
    expect(r.say[0].kind).toBe('rephrase')
    expect(summarize(r.state).lights.used).toBe(0)
    r = say(r.state, '')
    expect(r.say[0].kind).toBe('reprompt')
  })
  it('«sorry?» — переспросить вопрос, бесплатно: тот же вопрос медленнее', () => {
    const r = run('sorry')
    expect(r.say[0].kind).toBe('repeat')
    expect(r.say[0].slow).toBe(true)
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
    let r = run('a pizza please', 'large', 'both')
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
    expect(sum.assisted).toEqual([{ turn: 'both', forced: false }])
  })
  it('голосом «Pit help» то же самое, что кнопка', () => {
    const r = run('a pizza please', 'large', 'both', 'Pit help')
    expect(r.help.level).toBe(1)
    expect(r.say[1].text).toBe("I'm trying")
    expect(r.state.turnId).toBe('both')
  })
  it('помощь после ответа на цель записывает уровень в targetHits', () => {
    let r = run('a pizza please', 'large', 'both', 'Pit help')
    r = say(r.state, "I'm trying to please both")
    expect(summarize(r.state).targetHits[0]).toEqual({ turn: 'both', role: 'target', help: 1 })
  })
  it('больше трёх огоньков — билет всё равно положен: помощь не наказывается', () => {
    let r = beginDialog(MIKAFE)
    for (const a of ['a pizza please', 'large', 'both', "I'm trying to please both", 'cola']) {
      r = askHelp(r.state, MIKAFE)
      r = say(r.state, a)
    }
    const sum = summarize(r.state)
    expect(sum.lights.used).toBe(5)
    expect(sum.lights).toMatchObject({ over: true, ticketOk: true, clean: false })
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
    let r = run('a pizza please', 'large', 'both', "I'm trying to please both", 'juice', 'no thanks')
    expect(r.state.turnId).toBe('why')
    r = say(r.state, "I'm trying to eat healthy")
    expect(r.state.turnId).toBe('recall') // перед счётом Мия переспрашивает — фраза нужна второй раз
    r = say(r.state, "I'm trying to please both")
    expect(r.state.turnId).toBe('bill')
  })
  it('согласие на торт не обходит перенос: большой счёт ведёт к «I\'m trying to save money»', () => {
    let r = run('a pizza please', 'large', 'both', "I'm trying to please both", 'juice', 'yes please')
    expect(r.state.turnId).toBe('bigbill')
    r = say(r.state, 'yes')
    expect(r.state.turnId).toBe('bigbill') // «да» сцену не двигает: с собой только двадцать долларов
    expect(r.say[0].text).toMatch(/Think again/)
    r = say(r.state, "I'm trying to save money")
    expect(r.state.turnId).toBe('recall')
    expect(summarize(r.state).targetHits.map(h => h.role)).toEqual(['target', 'transfer'])
  })
  it('возврат: ответ по смыслу без фразы — Мия называет только начало рамки', () => {
    const r = run('a pizza please', 'large', 'both', "I'm trying to please both", 'cola', "I'm trying to eat less sugar", 'for my friends')
    expect(r.state.turnId).toBe('recall')
    expect(r.say[0].text).toMatch(/trying to/)
    expect(r.say[0].text).not.toMatch(/please both/)
  })
  it('состояние — чистый JSON и не мутируется', () => {
    const a = beginDialog(MIKAFE)
    const frozen = JSON.stringify(a.state)
    say(a.state, 'a pizza please')
    expect(JSON.stringify(a.state)).toBe(frozen)
    expect(JSON.parse(frozen)).toEqual(a.state)
  })
  it('после конца диалога ответы ничего не меняют', () => {
    const end = run('a pizza please', 'large', 'both', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", "I'm trying to please both", 'thank you')
    const again = say(end.state, 'hello')
    expect(again.done).toBe(true)
    expect(again.say).toEqual([])
  })
})

describe('выбор Мии заданий не закрывает', () => {
  it('молчание на обычном ходу: ответ в chosen, а не в got; шаг просьбы открыт, разбор называет это её выбором', () => {
    let r = run('a pizza please')
    for (const w of ['banana', 'bicycle']) r = say(r.state, w)
    const sum = summarize(r.state, MIKAFE)
    expect(sum.got).not.toContain('large')
    expect(sum.chosen).toEqual([expect.any(String)])
  })
})
