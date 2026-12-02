import { describe, it, expect } from 'vitest'
import { expandPattern } from './dialogPattern.js'
import { judgeTurn, omittedArticles } from './dialogJudge.js'
import { turnGrammar } from './dialogGrammar.js'
import { pickLine } from './dialogLines.js'
import { MIKAFE } from './mikafeSample.js'

const turn = id => MIKAFE.turns.find(t => t.id === id)

describe('expandPattern', () => {
  it('раскрывает необязательные слова и варианты', () => {
    const r = expandPattern('(a)? pizza (please)?')
    expect(r.open).toBe(false)
    expect(r.phrases.sort()).toEqual(['a pizza', 'a pizza please', 'pizza', 'pizza please'])
  })
  it('** без заполнителей — открытый шаблон, с заполнителями — закрытый', () => {
    expect(expandPattern("i'm trying to **").open).toBe(true)
    const r = expandPattern("i'm trying to **", { fillers: ['save money'] })
    expect(r).toEqual({ phrases: ['i am trying to save money'], open: false })
  })
  it('битый шаблон возвращает ошибку', () => {
    expect(expandPattern('(a|b').error).toBeTruthy()
  })
})

describe('judgeTurn', () => {
  it('принимает ответ с артиклем и без, пропуск артикля записывает', () => {
    const order = turn('order')
    const full = judgeTurn(order, 'a pizza please')
    expect(full.kind).toBe('intent')
    expect(full.articleOmitted).toEqual([])
    const bare = judgeTurn(order, 'pizza please')
    expect(bare.kind).toBe('intent')
    expect(bare.articleOmitted).toEqual(['a'])
    expect(judgeTurn(order, "I'd like a pizza").kind).toBe('intent')
  })
  it('целевая фраза принимается строго, неверная форма — «почти»', () => {
    const taste = turn('both')
    const ok = judgeTurn(taste, "I'm trying to please both")
    expect(ok.kind).toBe('intent')
    expect(ok.intent.target).toBe(true)
    const near = judgeTurn(taste, "I'm try to please both")
    expect(near.kind).toBe('near')
    expect(near.near.missed).toContain('trying')
  })
  it('боковые реплики, тишина и непонятное', () => {
    const order = turn('order')
    expect(judgeTurn(order, 'sorry').side).toBe('repeat')
    expect(judgeTurn(order, 'Pit help').side).toBe('help')
    expect(judgeTurn(order, 'I do not know').side).toBe('unsure')
    expect(judgeTurn(order, '').kind).toBe('silence')
    expect(judgeTurn(order, '   ').kind).toBe('silence')
    expect(judgeTurn(order, 'banana bicycle').kind).toBe('none')
  })
  it('интент хода важнее банка («no thanks» на десерте — интент, не боковое «no»)', () => {
    expect(judgeTurn(turn('dessert'), 'no thanks').intent.id).toBe('plainno')
  })
  it('перенос: рамка «I\'m trying to» + причина', () => {
    const r = judgeTurn(turn('dessert'), "no thanks I'm trying to save money")
    expect(r.intent.id).toBe('reason')
  })
})

describe('omittedArticles', () => {
  it('находит пропущенные артикли эталона', () => {
    expect(omittedArticles('a pizza please', 'pizza please')).toEqual(['a'])
    expect(omittedArticles('a pizza please', 'a pizza')).toEqual([])
    expect(omittedArticles(undefined, 'pizza')).toEqual([])
  })
})

describe('turnGrammar (словарь Vosk хода)', () => {
  it('в словаре: верная фраза в обеих формах, ошибочная форма и боковой банк', () => {
    const { grammar, open } = turnGrammar(turn('both'))
    expect(open).toBe(false)
    expect(grammar).toContain("i'm trying to please both")
    expect(grammar).toContain('i am trying to please both')
    expect(grammar.some(p => /\btry to please both\b/.test(p))).toBe(true)
    expect(grammar).toContain('pit help')
    expect(grammar).toContain('for my friends') // ответ по смыслу, но без фразы: Мия подтолкнёт началом
  })
  it('перенос закрыт заполнителями — Vosk, не системное', () => {
    const { grammar, open } = turnGrammar(turn('dessert'))
    expect(open).toBe(false)
    expect(grammar).toContain("no thanks i'm trying to save money")
  })
  it('шаблон со звёздочкой без заполнителей помечает ход открытым', () => {
    expect(turnGrammar({ intents: [{ id: 'x', say: 'i like **' }] }).open).toBe(true)
  })
})

describe('pickLine', () => {
  it('идёт по кругу и не повторяет подряд', () => {
    let memory = {}
    const seen = []
    for (let i = 0; i < 4; i++) { const r = pickLine(['a', 'b', 'c'], 'k', memory, 1); memory = r.memory; seen.push(r.line.text) }
    expect(seen).toEqual(['b', 'c', 'a', 'b'])
  })
  it('пустой список — нет реплики', () => {
    expect(pickLine([], 'k', {}).line).toBeNull()
  })
})
