import { describe, it, expect } from 'vitest'
import { MIKAFE_PARTS as D } from './mikafeParts.js'
import { validateDialog } from './dialogModel.js'
import { missingGloss } from './dialogGloss.js'
import { nudgeOptions } from './dialogNudge.js'
import { beginDialog, hear, summarize } from './dialogDirector.js'
import { guessIntent, isParts } from './dialogParts.js'
import { turnGrammar } from './dialogGrammar.js'

const play = answers => answers.reduce((r, t) => hear(r.state, D, t), beginDialog(D))
const kinds = r => r.say.map(l => `${l.who}/${l.kind}`)
const turn = id => D.turns.find(t => t.id === id)

describe('«Микафе» в режиме частей: образец', () => {
  it('проверка чиста, словарик полный, все ходы на закрытом словаре Vosk', () => {
    expect(isParts(D)).toBe(true)
    expect(validateDialog(D)).toEqual([])
    expect(missingGloss(D)).toEqual([])
    for (const t of D.turns) expect(turnGrammar(t).open).toBe(false)
  })
  it('часть фразы без ответа target / transfer — ошибка проверки', () => {
    const bad = { ...D, target: { ...D.target, parts: [...D.target.parts, 'please both'] } }
    expect(validateDialog(bad).some(p => p.level === 'error' && p.path === 'target.parts')).toBe(true)
  })
  it('молча сцена доходит до конца: тупиков нет', () => {
    let r = beginDialog(D)
    for (let i = 0; i < 60 && !r.done; i++) r = hear(r.state, D, '')
    expect(r.done).toBe(true)
  })
})

describe('опоры видны с начала хода', () => {
  it('варианты включены уже на первом ходу и на каждом следующем', () => {
    expect(beginDialog(D).state.nudged).toEqual({ hello: true })
    expect(play(['hi']).state.nudged.order).toBe(true)
  })
  it('варианты — ведущие дальше ответы целиком, с переводом и картинкой; возвраты и скрытые (hint: false) не показываются', () => {
    expect(nudgeOptions(turn('size'), true).items).toEqual([{ text: 'Large, please', ru: 'большую, пожалуйста', icon: 'large' }, { text: 'Small, please', ru: 'маленькую, пожалуйста', icon: 'small' }])
    expect(nudgeOptions(turn('order'), true).items.map(i => i.text)).toEqual(['A pizza, please'])
    expect(nudgeOptions(turn('more'), true).items.map(i => i.text)).toEqual(['Yes, both', 'No, thanks'])
    expect(nudgeOptions(turn('dessert'), true).items[0].text).toBe("No thanks, I'm trying to save money")
  })
})

describe('смысл двигает вперёд: выбор настоящий', () => {
  it('маленькая пицца и один вкус принимаются; после одного вкуса Мия предлагает пополам — второй шанс на «both»', () => {
    const r = play(['hi', 'a pizza please', 'small please', 'cheese'])
    expect(kinds(r)).toEqual(['npc/react', 'npc/ask'])
    expect(r.state.turnId).toBe('more')
    expect(play(['hi', 'yes', 'small', 'cheese', 'no thanks']).state.turnId).toBe('dessert')
  })
  it('части фразы засчитываются там, где прозвучали: both — звезда 2, I\'m trying to — звезда 3', () => {
    const r = play(['hi', 'yes', 'large', 'both please', "no thanks i'm trying to save money", 'thank you'])
    expect(r.done).toBe(true)
    expect(summarize(r.state, D).stars.list).toEqual([true, true, true])
    const plain = play(['hi', 'yes', 'large', 'cheese', 'no', 'no thanks', 'no', 'thank you'])
    expect(plain.done).toBe(true)
    expect(summarize(plain.state, D).stars.list).toEqual([true, false, false])
  })
  it('торт можно взять: счёт тридцать долларов', () => {
    expect(play(['hi', 'yes', 'large', 'both', 'yes please']).state.turnId).toBe('bill30')
  })
})

describe('переспрос как у живого человека', () => {
  it('непонятный ответ: Мия угадывает и уточняет; «yes» ведёт дальше', () => {
    const r = play(['hi', 'yes', 'blah blah'])
    expect(kinds(r)).toEqual(['npc/confirm'])
    expect(r.say[0].text).toBe('Large, right?')
    const y = hear(r.state, D, 'yes')
    expect(kinds(y)).toEqual(['npc/react', 'npc/ask'])
    expect(y.state.turnId).toBe('taste')
    expect(y.state.soft).toEqual(['size'])
  })
  it('угадывает по услышанным словам: «a small big thing» → Small', () => {
    expect(guessIntent(turn('size'), 'the small thing').id).toBe('small')
    expect(guessIntent(turn('size'), 'blah').id).toBe('large')
  })
  it('«no» на уточнение — Мия называет варианты; снова непонятно — решает сама и идёт дальше', () => {
    const n = play(['hi', 'yes', 'blah', 'no'])
    expect(kinds(n)).toEqual(['npc/reprompt'])
    expect(n.state.turnId).toBe('size')
    const again = hear(n.state, D, 'blah')
    expect(again.state.turnId).toBe('taste')
    expect(again.say.at(-1).kind).toBe('ask')
  })
  it('уточнение «Both, right?» → yes: сцена идёт дальше, но слово ученик не сказал — звезда за него не горит', () => {
    const r = play(['hi', 'yes', 'large', 'blah', 'yes'])
    expect(r.state.turnId).toBe('dessert')
    expect(r.state.targetHits).toEqual([])
  })
  it('верный ответ после уточнения принимается как обычный', () => {
    const r = play(['hi', 'yes', 'blah', 'small please'])
    expect(r.state.turnId).toBe('taste')
    expect(r.state.confirm).toBe(null)
  })
})
