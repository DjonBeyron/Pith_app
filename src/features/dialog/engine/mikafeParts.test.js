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
  it('молча сцена доходит до обязательного хода про десерт и дальше не идёт; с причиной — до конца', () => {
    let r = beginDialog(D)
    for (let i = 0; i < 60 && !r.done; i++) r = hear(r.state, D, '')
    expect(r.done).toBe(false); expect(r.state.turnId).toBe('dessert')
    r = hear(r.state, D, "i'm trying to save money")
    for (let i = 0; i < 20 && !r.done; i++) r = hear(r.state, D, '')
    expect(r.done).toBe(false); expect(r.state.turnId).toBe('drink') // следующее предложение (кола) — тоже обязательный ход
    for (const t of ['no thanks am trying to drink less soda', "i'm trying to eat less sugar", "i am trying to lose weight"]) r = hear(r.state, D, t)
    for (let i = 0; i < 10 && !r.done; i++) r = hear(r.state, D, '')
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
    expect(nudgeOptions(turn('dessert'), true).items.map(i => i.text)).toEqual(["No thanks, I'm trying to save money", "No thanks, I'm trying to eat less sugar", "No thanks, I'm trying to eat healthy"])
  })
})

describe('смысл двигает вперёд: выбор настоящий', () => {
  it('маленькая пицца принимается; один вкус — Мия переспрашивает «Not both?» (Пит просил обе), «both» ведёт дальше', () => {
    let r = play(['hi', 'a pizza please', 'small please', 'cheese'])
    expect(kinds(r)).toEqual(['npc/echo']); expect(r.say[0].text).toBe('Only cheese? Not both?'); expect(r.state.turnId).toBe('taste')
    r = hear(r.state, D, 'both please')
    expect(kinds(r)).toEqual(['npc/react', 'npc/ask'])
    expect(r.say[0].text).toBe('Good choice!')
    expect(r.state.turnId).toBe('dessert')
    expect(play(['hi', 'one pizza please']).say[0].text).toBe('Sure!')
  })
  it('части фразы засчитываются там, где прозвучали: both — звезда 2, I\'m trying to — звезда 3', () => {
    const r = play(['hi', 'yes', 'large', 'both please', "no thanks i'm trying to eat less sugar", "i'm trying to save money", "i'm trying to lose weight", "i'm trying to eat healthy", 'thanks'])
    expect(r.done).toBe(true)
    expect(summarize(r.state, D).stars.list).toEqual([true, true, true])
  })
  it('ход про десерт обязательный: «No, thanks» — «Why not?», «Yes» — предлагает ещё, непонятное и уточнение не проводят; дальше — только «I\'m trying to …»', () => {
    const at = ['hi', 'yes', 'large', 'both']
    const no = play([...at, 'no thanks'])
    expect(no.state.turnId).toBe('dessert'); expect(no.say.map(l => l.text)).toEqual(['Really? Why not?']); expect(no.state.nudged.dessert).toBe(true)
    const yes = play([...at, 'yes please'])
    expect(yes.state.turnId).toBe('dessert'); expect(yes.say[0].text).toBe('Sure! And some ice cream?')
    let r = play([...at, 'blah blah'])
    expect(kinds(r)).toEqual(['npc/reprompt'])
    for (const t of ['blah', 'yes', 'no', '', 'blah', 'no thanks', 'blah']) { r = hear(r.state, D, t); expect(r.state.turnId).toBe('dessert'); expect(r.say.length).toBeGreaterThan(0) }
    r = hear(r.state, D, "no thanks i'm trying to eat healthy")
    expect(r.state.turnId).toBe('drink'); expect(r.say.map(l => l.text)).toEqual(['No problem!', 'A cola then? Only one dollar!'])
    r = hear(r.state, D, 'a cola please'); expect(r.state.turnId).toBe('drink'); expect(r.say[0].text).toBe('Sure! And a cake?')
    r = hear(r.state, D, "no thanks i'm trying to drink less soda")
    expect(r.state.turnId).toBe('ice'); expect(r.say.map(l => l.text)).toEqual(['I see.', 'Some ice cream then? It is very good!'])
    expect(D.turns.map(t => t.id)).toEqual(['hello', 'order', 'size', 'taste', 'dessert', 'drink', 'ice', 'salad', 'bye'])
  })
  it('настойчивая Мия: одну причину дважды не принимает — «You said that!», новая ведёт дальше; четыре отказа — до прощания', () => {
    let r = play(['hi', 'yes', 'large', 'both', "no thanks i'm trying to save money"])
    expect(r.state.turnId).toBe('drink')
    r = hear(r.state, D, "no thanks i'm trying to save money")
    expect(r.state.turnId).toBe('drink'); expect(kinds(r)).toEqual(['npc/echo']); expect(r.say[0].text).toBe('You said that! Another reason?'); expect(r.state.nudged.drink).toBe(true)
    r = hear(r.state, D, "am trying to drink less soda"); expect(r.state.turnId).toBe('ice')
    r = hear(r.state, D, "i'm trying to drink less soda"); expect(r.state.turnId).toBe('ice'); expect(r.say[0].text).toBe('Again? Another reason, please!')
    r = hear(r.state, D, "i'm trying to eat less sugar"); expect(r.state.turnId).toBe('salad')
    r = hear(r.state, D, "i'm trying to lose weight"); expect(r.state.turnId).toBe('bye')
    expect(r.state.said).toEqual(['save money', 'drink less soda', 'eat less sugar', 'lose weight'])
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

describe('просьба Пита и вариативность', () => {
  it('просьба — scene.brief, Пит говорит её в кружке перед кафе', () => {
    expect(D.scene.brief.ru).toMatch(/обе/); expect(D.scene.brief.ru).toMatch(/стараюсь экономить/)
    expect(D.intro[0].lines.join(' ')).toMatch(/просьба.*обе.*стараюсь экономить/)
  })
  it('другой seed — другие вопросы Мии', () => {
    const a = beginDialog(D), b = beginDialog(D, { seed: 1 })
    const ask = r => hear(hear(r.state, D, 'hi').state, D, 'yes').say.at(-1).text
    expect(ask(a)).toBe('Small or large?'); expect(ask(b)).toBe('Large or small?')
  })
})
