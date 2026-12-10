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

describe('опоры появляются не сразу', () => {
  it('в начале хода вариантов нет — ученик пробует сам; заминка включает их', () => {
    expect(beginDialog(D).state.nudged).toEqual({})
    expect(play(['hi']).state.nudged.order).toBeUndefined()
    expect(play(['hi', '']).state.nudged.order).toBe(true)
  })
  it('варианты — все ведущие дальше ответы целиком, с картинкой и без перевода; возвраты и скрытые (hint: false) не показываются', () => {
    expect(nudgeOptions(turn('size'), true).items).toEqual([{ text: 'Large, please', ru: '', icon: 'large' }, { text: 'Small, please', ru: '', icon: 'small' }])
    expect(nudgeOptions(turn('order'), true).items.map(i => i.text)).toEqual(['A pizza, please', 'One pizza, please']) // те же формы ответа, что на репетиции (intent.also)
    expect(nudgeOptions(turn('hello'), true).items.map(i => i.text)).toEqual(['Hello', 'Hi', 'Hey'])
    expect(nudgeOptions(turn('bye'), true).items.map(i => i.text)).toEqual(['Thank you', 'Thanks', 'Bye'])
    expect(nudgeOptions(turn('dessert'), true).items.map(i => i.text)).toEqual(["No thanks, I'm trying to save money", 'No, thanks', 'Yes, please'])
  })
})

describe('смысл двигает вперёд: выбор настоящий', () => {
  it('маленькая пицца и один вкус принимаются и ведут дальше: Мия отвечает коротко, как в уроке с Питом', () => {
    const r = play(['hi', 'a pizza please', 'small please', 'cheese'])
    expect(kinds(r)).toEqual(['npc/react', 'npc/ask'])
    expect(r.say[0].text).toBe('Good choice!')
    expect(r.state.turnId).toBe('dessert')
    expect(play(['hi', 'one pizza please']).say[0].text).toBe('Sure!')
  })
  it('части фразы засчитываются там, где прозвучали: both — звезда 2, I\'m trying to — звезда 3', () => {
    const r = play(['hi', 'yes', 'large', 'both please', "no thanks i'm trying to eat less sugar", 'thanks'])
    expect(r.done).toBe(true)
    expect(summarize(r.state, D).stars.list).toEqual([true, true, true])
    const plain = play(['hi', 'yes', 'large', 'cheese', 'no thanks', 'bye'])
    expect(plain.done).toBe(true)
    expect(summarize(plain.state, D).stars.list).toEqual([true, false, false])
  })
  it('торт можно взять; после десерта — прощание, счёта с числами нет', () => {
    const r = play(['hi', 'yes', 'large', 'both', 'yes please'])
    expect(r.state.turnId).toBe('bye')
    expect(r.say.map(l => l.text)).toEqual(['Sure!', 'Thank you. See you soon!'])
    expect(D.turns.map(t => t.id)).toEqual(['hello', 'order', 'size', 'taste', 'dessert', 'bye'])
    expect(D.scene.brief.ru).toBe('Закажи пиццу')
  })
  it('«Sorry?», «Again, please», «Slowly, please» на любом ходу: Мия повторяет вопрос медленнее', () => {
    for (const t of ['sorry', 'again please', 'slowly please']) {
      const r = play(['hi', 'yes', t])
      expect(r.state.turnId).toBe('size')
      expect(r.say.filter(l => l.who === 'npc').every(l => l.slow)).toBe(true)
      expect(r.say.at(-1).text).toBe('Small or large?')
    }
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
