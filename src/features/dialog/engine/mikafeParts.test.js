import { judgeTurn as judgeStrict } from './dialogJudge.js'
import { describe, it, expect } from 'vitest'
import { MIKAFE_PARTS as D } from './mikafeParts.js'
import { validateDialog } from './dialogModel.js'
import { missingGloss } from './dialogGloss.js'
import { nudgeOptions } from './dialogNudge.js'
import { beginDialog, hear, summarize, idleNudge } from './dialogDirector.js'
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
    for (const t of ['no thanks am trying to drink less soda', "i'm trying to eat less"]) r = hear(r.state, D, t)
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
    expect(nudgeOptions(turn('size'), true).items).toEqual([{ text: 'Large, please', ru: '', tr: expect.any(String), icon: 'large' }, { text: 'Small, please', ru: '', tr: expect.any(String), icon: 'small' }])
    expect(nudgeOptions(turn('order'), true).items.map(i => i.text)).toEqual(['A pizza, please', 'One pizza, please']) // те же формы ответа, что на репетиции (intent.also)
    expect(nudgeOptions(turn('hello'), true).items.map(i => i.text)).toEqual(['Hello', 'Hi', 'Hey'])
    expect(nudgeOptions(turn('bye'), true).items.map(i => i.text)).toEqual(['Thank you', 'Thanks', 'Bye'])
    expect(nudgeOptions(turn('dessert'), true).items.map(i => i.text)).toEqual(["I'm trying to…", '… save money', '… eat less sugar', '… eat healthy', 'Yes, please']) // конструкция, её ветки и одна подсказка согласия (владелец 2026-12-20)
    expect(nudgeOptions(turn('drink'), true).items.map(i => i.text)).toEqual(["I'm trying to…", '… drink less soda', '… eat less sugar', '… eat healthy', 'Sure, a cola']) // «экономлю» на колу за доллар не работает — ветки нет
  })
})

describe('смысл двигает вперёд: выбор настоящий', () => {
  it('один вкус принимается: Мия один раз предлагает «half and half» и не повторяется; «both» ведёт дальше сразу', () => {
    let r = play(['hi', 'a pizza please', 'small please', 'cheese'])
    expect(kinds(r)).toEqual(['npc/react', 'npc/ask']); expect(r.say.map(l => l.text)).toEqual(['Cheese, okay!', 'We can do half and half! Would you like that?']); expect(r.state.turnId).toBe('half')
    const again = hear(r.state, D, 'cheese please') // тот же ответ второй раз — другой ответ Мии, сцена идёт дальше
    expect(again.say[0].text).toBe('Okay, no problem!'); expect(again.state.turnId).toBe('dessert')
    const yes = hear(r.state, D, 'yes please'); expect(yes.say[0].text).toBe('Great! Half and half.'); expect(yes.state.turnId).toBe('dessert')
    r = hear(play(['hi', 'yes', 'large']).state, D, 'both please')
    expect(r.say[0].text).toBe('Good choice!'); expect(r.state.turnId).toBe('dessert')
    expect(play(['hi', 'one pizza please']).say[0].text).toBe('Sure!')
  })
  it('просьба Пита: обе пиццы — исполнена (в т.ч. через «half and half»), одна — нет; сцену это не ломает', () => {
    const got = a => summarize(play(a).state, D).got
    const done = g => g.some(id => D.wish.intents.includes(id))
    expect(done(got(['hi', 'yes', 'large', 'both']))).toBe(true)
    expect(done(got(['hi', 'yes', 'large', 'pepperoni', 'yes']))).toBe(true)
    expect(done(got(['hi', 'yes', 'large', 'pepperoni', 'both please']))).toBe(true)
    expect(done(got(['hi', 'yes', 'large', 'cheese', 'no thanks']))).toBe(false)
    const r = play(['hi', 'yes', 'large', 'cheese', 'no thanks', "i'm trying to save money", "i'm trying to eat healthy", "i'm trying to eat less", 'bye'])
    expect(r.done).toBe(true)
  })
  it('части фразы засчитываются там, где прозвучали: both — звезда 2, I\'m trying to — звезда 3', () => {
    const r = play(['hi', 'yes', 'large', 'both please', "no thanks i'm trying to eat less sugar", "i'm trying to save money", "i'm trying to drink less coffee", 'thanks'])
    expect(r.done).toBe(true)
    expect(summarize(r.state, D).stars.list).toEqual([true, true, true])
  })
  it('ход про торт обязательный: простые отказы разные — «Why not?», «Yes» — Мия называет цену, непонятное не проводит', () => {
    const at = ['hi', 'yes', 'large', 'both']
    for (const t of ['no thanks', 'not today thanks', "i'm good thanks", 'maybe later']) { const no = play([...at, t]); expect(no.state.turnId).toBe('dessert'); expect(no.say.map(l => l.text)).toEqual(['Really? Why not?']); expect(no.state.nudged.dessert).toBeUndefined(); expect(idleNudge(no.state, D).state.nudged.dessert).toBe(true) } // сразу после сказанного подсказок нет, только после молчания (владелец 2026-12-25)
    const yes = play([...at, 'yes please']) // согласие принимается (владелец 2026-12-20): торт куплен, сцена идёт дальше
    expect(yes.state.turnId).toBe('salad'); expect(yes.say[0].text).toBe('Good choice!'); expect(yes.state.got).toContain('dessert-yes'); expect(yes.state.counters.buy).toBe(1)
    let r = play([...at, 'blah blah'])
    expect(kinds(r)).toEqual(['npc/reprompt'])
    for (const t of ['blah', 'no', '', 'blah', 'no thanks', 'blah']) { r = hear(r.state, D, t); expect(r.state.turnId).toBe('dessert'); expect(r.say.length).toBeGreaterThan(0) }
    expect(D.turns.map(t => t.id)).toEqual(['hello', 'order', 'size', 'taste', 'half', 'dessert', 'drink', 'salad', 'coffee', 'bye', 'bye-more'])
  })
  it('что-то куплено — Мия прощается без «только пицца»; ничего не куплено — как раньше', () => {
    const at = ['hi', 'yes', 'large', 'both']
    const bought = play([...at, 'yes please', "i'm trying to eat less", 'yes a coffee'])
    expect(bought.state.turnId).toBe('bye-more'); expect(bought.state.got).toEqual(expect.arrayContaining(['dessert-yes', 'coffee-yes']))
    const none = play([...at, "i'm trying to eat less sugar", "i'm trying to eat less", "i'm trying to sleep better"])
    expect(none.state.turnId).toBe('bye')
    const cola = play([...at, "i'm trying to save money", 'sure a cola', "i'm trying to eat less"]) // колу предлагали (и взяли) — кофе уже не предлагают
    expect(cola.state.turnId).toBe('bye-more')
  })
  it('умная Мия: отвечает по причине и подбирает следующее предложение под неё', () => {
    const at = ['hi', 'yes', 'large', 'both']
    let r = play([...at, "no thanks i'm trying to save money"]) // экономишь → кола за доллар
    expect(r.say.map(l => l.text)).toEqual(['Oh, I see!', 'A cola then? Only one dollar!']); expect(r.state.turnId).toBe('drink')
    r = hear(r.state, D, "i'm trying to save money") // «экономлю» на доллар не работает
    expect(r.state.turnId).toBe('drink'); expect(r.say[0].text).toBe('But it is only one dollar!')
    r = hear(r.state, D, 'am trying to drink less soda')
    expect(r.say.map(l => l.text)).toEqual(['No soda? I see!', 'A salad then? Very healthy!']); expect(r.state.turnId).toBe('salad')
    r = hear(r.state, D, "i'm trying to save money") // причина уже звучала
    expect(r.state.turnId).toBe('salad'); expect(kinds(r)).toEqual(['npc/echo']); expect(r.say[0].text).toBe('I know! But why not this one?')
    r = hear(r.state, D, "i'm trying to eat less"); expect(r.state.turnId).toBe('bye') // после колы салат — последнее предложение
    expect(r.state.said).toEqual(['save money', 'drink less soda', 'eat less'])
    r = play([...at, "i'm trying to eat less sugar"]) // без сахара → салат, колу Мия не предлагает
    expect(r.say.map(l => l.text)).toEqual(['No sugar? Okay!', 'A salad then? Very healthy!'])
    r = hear(r.state, D, "i'm trying to save money"); expect(r.say.map(l => l.text)).toEqual(['Oh, I see!', 'A coffee then? Only one dollar!'])
    r = hear(r.state, D, "i'm trying to be quick"); expect(r.state.turnId).toBe('bye') // любая другая причина тоже принимается
  })
  it('«Sorry?», «Again, please», «Slowly, please» на любом ходу: Мия повторяет вопрос медленнее', () => {
    for (const t of ['sorry', 'again please', 'slowly please']) {
      const r = play(['hi', 'yes', t])
      expect(r.state.turnId).toBe('size')
      expect(r.say.filter(l => l.who === 'npc').every(l => l.slow)).toBe(true)
      expect(r.say.at(-1).text).toBe('Small or large for you?')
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
  it('просьба — scene.brief (плашка «Пит просит» в сцене); своего кружка у образца нет — идёт стандартный', () => {
    expect(D.scene.brief.ru).toMatch(/обе/); expect(D.scene.brief.ru).not.toMatch(/стараюсь|экономи|сахар/) // причин Пит не называет (владелец 2026-12-20): иначе ответ ученика с другой причиной ему противоречит
    expect(D.intro).toBeUndefined()
  })
  it('другой seed — другие вопросы Мии', () => {
    const a = beginDialog(D), b = beginDialog(D, { seed: 1 })
    const ask = r => hear(hear(r.state, D, 'hi').state, D, 'yes').say.at(-1).text
    expect(ask(a)).toBe('Small or large for you?'); expect(ask(b)).toBe('What size? Small or large?')
  })
})

describe('подсказки конструкции «I\'m trying to…» (переводы)', () => {
  it('перевод начала — «я стараюсь…», у веток — только продолжение', () => {
    const frame = D.turns.flatMap(t => { const o = nudgeOptions(t, true); return o?.items.some(i => i.stem) ? [o.items] : [] })[0]
    expect(frame).toBeTruthy()
    expect(frame[0].tr).toBe('я стараюсь…')
    const br = frame.filter(i => i.branch)
    expect(br.length).toBeGreaterThan(1)
    for (const b of br) { expect(b.tr.startsWith('… ')).toBe(true); expect(b.tr).not.toContain('стараюсь') }
  })
})

describe('причина отказа — строго по смыслу предложения (журнал владельца 2026-12-20)', () => {
  const turn = id => D.turns.find(t => t.id === id)
  it('на кофе «пью меньше газировки» сцену не ведёт: Мия удивляется и ждёт другую причину', () => {
    const j = judgeStrict(turn('coffee'), "am trying to drink less soda")
    expect(j.intent.id).toBe('coffee-soda-wrong'); expect(j.intent.retry).toBe(true); expect(j.intent.react[0].text).toMatch(/coffee/)
    expect(judgeStrict(turn('coffee'), "i'm trying to drink less coffee").intent.id).toBe('coffee-coffee')
  })
  it('«любой причины» больше нет: слова не из списка — непонятный ответ', () => {
    expect(judgeStrict(turn('salad'), 'am trying to less').kind).toBe('none')
    for (const t of D.turns) for (const it of t.intents ?? []) expect([it.say].flat().join(' ')).not.toMatch(/\*\*/)
  })
})
