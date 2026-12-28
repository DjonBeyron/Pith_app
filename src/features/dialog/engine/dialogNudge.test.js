import { describe, it, expect } from 'vitest'
import { nudgeOptions, splitFrameTr } from './dialogNudge.js'
import { glossOf, missingGloss, wordKey } from './dialogGloss.js'
import { starsInfo } from './dialogStars.js'
import { beginDialog, hear, askHelp, repeatAsk, summarize } from './dialogDirector.js'
import { MIKAFE_EASY as D } from './mikafeEasy.js'
import { validateDialog } from './dialogModel.js'

const play = answers => answers.reduce((r, t) => hear(r.state, D, t), beginDialog(D))
const turn = id => D.turns.find(t => t.id === id)

describe('«Микафе» для новичка', () => {
  it('проверка чиста; вопрос Мии — последняя фраза не длиннее пяти слов', () => {
    expect(validateDialog(D)).toEqual([])
    for (const t of D.turns) expect(t.ask[0].text.split(/[.!?]\s*/).filter(Boolean).at(-1).split(/\s+/).length).toBeLessThanOrEqual(5)
  })
  it('молча сцена не тупик: обычный ход решает Мия, на ходе с фразой ждёт — образец на пилюле, по ней идём дальше', () => {
    let r = beginDialog(D)
    for (let i = 0; i < 40 && !r.done; i++) {
      r = hear(r.state, D, '')
      const at = D.turns.find(t => t.id === r.state.turnId)
      if (r.state.model?.[at.id]) r = hear(r.state, D, nudgeOptions(at, false, D.lesson, true).items[0].text.toLowerCase())
    }
    expect(r.done).toBe(true)
  })
})

describe('варианты ответа после первой заминки', () => {
  it('обычный ход — до двух ВЕРНЫХ ответов с переводом; целевая фраза — только начало; перенос — рамка', () => {
    expect(nudgeOptions(turn('size'))).toEqual({ lead: 'можно сказать', items: [{ text: 'large', ru: 'большую', tr: 'большую' }, { text: 'small', ru: 'маленькую', tr: 'маленькую' }] })
    expect(nudgeOptions(turn('order')).items.map(i => i.text)).toEqual(['a pizza please', 'yes'])
    expect(nudgeOptions(turn('both'))).toEqual({ lead: 'начни так', items: [{ text: "I'm trying…", ru: '', tr: '' }] })
    expect(nudgeOptions(turn('why'))).toEqual({ lead: 'начни так', items: [{ text: "i'm trying to …", ru: 'я пытаюсь …', tr: 'я пытаюсь …' }] })
    expect(nudgeOptions({ nudge: 'скажи hi', intents: [] }).items).toEqual([{ text: 'скажи hi', ru: '', tr: '' }])
    expect(nudgeOptions({ intents: [{ id: 'x', say: 'no', retry: true }] })).toBe(null)
  })
  it('перевод — отдельным полем tr: в режиме частей ru пуст, а tr несёт перевод ответа (в том числе у also-форм и веток)', () => {
    expect(nudgeOptions(turn('size')).items.map(i => i.tr)).toEqual(['большую', 'маленькую'])
    const parts = nudgeOptions(turn('size'), true).items
    expect(parts.every(i => i.ru === '')).toBe(true)
    expect(parts.map(i => i.tr)).toEqual(turn('size').intents.filter(i => !i.retry && i.hint !== false).slice(0, 2).map(i => i.ru ?? ''))
    const T = { id: 't', intents: [{ id: 'a', say: 'Hello', ru: 'привет', also: ['Hi', 'Hey'] }] }
    expect(nudgeOptions(T, true).items.map(i => [i.text, i.ru, i.tr])).toEqual([['Hello', '', 'привет'], ['Hi', '', 'привет'], ['Hey', '', 'привет']])
    expect(nudgeOptions({ nudge: 'скажи hi', intents: [] }).items[0].tr).toBe('')
  })
  it('ответы, которые Мия не принимает (retry), в варианты не попадают', () => {
    for (const t of D.turns) for (const it of nudgeOptions(t)?.items ?? []) expect(t.intents.filter(i => i.retry).map(i => i.ideal)).not.toContain(it.text)
  })
  it('включаются один раз на ход после заминки, бесплатно; Пит при этом молчит', () => {
    expect(play(['hi']).state.nudged.order).toBeUndefined()
    const r = play(['hi', ''])
    expect(r.say.map(l => `${l.who}/${l.kind}`)).toEqual(['npc/rephrase'])
    expect(r.state.nudged).toEqual({ order: true })
    expect(r.state.lights).toEqual([])
    expect(play(['hi', '', 'yes']).state.nudged.size).toBeUndefined()
  })
  it('на ходе с целевой фразой начало фразы — первая ступень: «Пит, помоги» после неё даёт вторую', () => {
    const r = play(['hi', 'yes', 'large', 'both', ''])
    expect(r.state.nudged.both).toBe(true)
    expect(askHelp(r.state, D).help.level).toBe(2)
  })
})

describe('«Ещё раз» — Мия повторяет медленнее', () => {
  it('реплика повтора помечена slow, обычные — нет', () => {
    const b = beginDialog(D)
    expect(b.say[0].slow).toBeUndefined()
    expect(repeatAsk(b.state, D).say.every(l => l.slow === true)).toBe(true)
  })
})

describe('словарик: перевод слова Мии по тапу', () => {
  it('у образца переведено каждое слово реплик Мии', () => { expect(missingGloss(D)).toEqual([]) })
  it('слово ищется без знаков и регистра; нет в словарике — пусто', () => {
    expect(glossOf(D, 'Pizza?')).toBe('пицца')
    expect(wordKey("I'm")).toBe("i'm")
    expect(glossOf(D, 'banana')).toBe('')
  })
})

describe('звёзды по настоящему прохождению сцены', () => {
  const whole = ['hi', 'yes', 'large', 'both', "i'm trying to please both", "no thanks i'm trying to save money", 'thank you']
  it('пока сцена не окончена — звёзд нет; пройдена без заминок — все три', () => {
    expect(starsInfo(beginDialog(D).state, D).count).toBe(0)
    expect(starsInfo(play(['hi']).state, D).list).toEqual([false, false, false])
    const end = play(whole)
    expect(end.done).toBe(true)
    expect(summarize(end.state, D).stars).toMatchObject({ list: [true, true, true], count: 3, total: 3, hints: 0 })
  })
  it('ответ после показанных пилюль — подсказка: одна прощается, две — нет; перевод и повтор не считаются', () => {
    const one = play(['', ...whole])
    expect(one.done).toBe(true)
    expect(starsInfo(one.state, D)).toMatchObject({ hints: 1, list: [true, true, true] })
    const two = play(['', 'hi', '', ...whole.slice(1)])
    expect(two.done).toBe(true)
    expect(starsInfo(two.state, D)).toMatchObject({ hints: 2 })
    expect(starsInfo(two.state, D).list[2]).toBe(false)
    expect(starsInfo(play(['again please', ...whole]).state, D).hints).toBe(0)
  })
})

describe('перевод конструкции с ветками', () => {
  it('общее начало — у начала, у веток только продолжения', () => {
    expect(splitFrameTr(['я стараюсь экономить', 'я стараюсь есть меньше сахара'])).toEqual({ stem: 'я стараюсь…', rest: ['… экономить', '… есть меньше сахара'] })
    expect(splitFrameTr(['Я стараюсь экономить', 'я стараюсь питаться правильно', 'я стараюсь пить меньше кофе']).stem).toBe('Я стараюсь…')
  })
  it('нет общего начала или ветка совпадает с ним целиком — начало без перевода, у веток целые', () => {
    expect(splitFrameTr(['мне нужно экономить', 'я стараюсь спать'])).toEqual({ stem: '', rest: ['мне нужно экономить', 'я стараюсь спать'] })
    expect(splitFrameTr(['я стараюсь', 'я стараюсь спать'])).toEqual({ stem: '', rest: ['я стараюсь', 'я стараюсь спать'] })
    expect(splitFrameTr(['', 'я стараюсь спать']).stem).toBe('')
  })
}
)
