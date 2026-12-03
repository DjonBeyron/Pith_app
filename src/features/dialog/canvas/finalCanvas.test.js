import { describe, it, expect } from 'vitest'
import { buildFinalGraph, orderTurns, visitPart, turnEvents, targetsOf, plainAnswer, linesFor } from './finalGraph.js'
import { patchTurn, patchIntent, addTurn, removeTurn, renameTurn, addIntent, removeIntent, renameIntent, addRevisit, removeRevisit, patchMeta, setStart } from './finalEdit.js'
import { validateDialog } from '../engine/dialogModel.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const errors = d => validateDialog(d).filter(p => p.level === 'error')

describe('холст финала: граф из диалога', () => {
  const g = buildFinalGraph(MIKAFE, 1)
  it('на каждый ход — одна нода вопроса (события внутри неё), на каждый ответ — своя нода, плюс «Старт» и «Конец»', () => {
    const count = k => g.nodes.filter(n => n.kind === k).length
    expect(count('ask')).toBe(MIKAFE.turns.length)
    expect(count('intent')).toBe(MIKAFE.turns.reduce((n, t) => n + t.intents.length, 0))
    expect([count('start'), count('end'), count('events')]).toEqual([1, 1, 0])
    expect(g.nodes.find(n => n.key === 'ask:both').events.map(e => e.name)).toContain('Почти верно')
    expect(g.links).toHaveLength(count('intent')) // короткая связь «вопрос → ответ» у каждого ответа
  })
  it('текст не обрезается: длинный текст делает ноду выше', () => {
    expect(linesFor('one two three', 30)).toBe(1)
    expect(linesFor('Welcome to Mikafe. The best cafe in town, obviously. What would you like?', 30)).toBe(3)
    const h = d => buildFinalGraph(d, 1).nodes.find(n => n.key === 'int:size:large').h
    const long = patchIntent(MIKAFE, 1, 'size', 'large', { react: [{ text: 'A large one. Naturally. '.repeat(6), ru: 'Большую. Естественно. '.repeat(6) }] })
    expect(h(long)).toBeGreaterThan(h(MIKAFE) + 100)
  })
  it('связи не проходят под нодами: идут по коридорам между колонками и над сценой', () => {
    const inside = (p, q, n) => { // отрезок p–q (горизонталь или вертикаль) задевает тело ноды
      const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y)
      return x0 < n.x + n.w - 1 && x1 > n.x + 1 && y0 < n.y + n.h - 1 && y1 > n.y + 1
    }
    for (const e of g.edges) for (let i = 0; i + 1 < e.pts.length; i++) for (const n of g.nodes) expect(inside(e.pts[i], e.pts[i + 1], n), `${e.from} → ${e.to} × ${n.key}`).toBe(false)
    expect(g.edges[0]).toMatchObject({ from: 'start', to: 'order' })
    expect(g.bounds.y0).toBeLessThan(0) // дальние связи ушли в коридор над сценой
  })
  it('ходы идут слева направо по сцене и пронумерованы; ответы — #ход.ответ; ноды не налезают друг на друга', () => {
    const order = orderTurns(visitPart(MIKAFE))
    expect(order.map(o => `${o.num}:${o.turn.id}`).slice(0, 5)).toEqual(['1:order', '2:size', '3:taste', '4:both', '5:drink'])
    expect(order.some(o => o.lost)).toBe(false)
    const lv = id => order.find(o => o.turn.id === id).level
    expect(lv('why')).toBe(lv('bigbill')) // ветки одного шага стоят в одной колонке
    expect(lv('recall')).toBeGreaterThan(lv('why')) // ход встаёт правее всех, кто в него ведёт
    expect(lv('bill')).toBe(lv('recall') + 1)
    expect(g.nodes.find(n => n.key === 'int:size:small').seq).toBe('2.2')
    expect(g.zones.map(z => z.num)).toEqual(order.map(o => o.num))
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    for (const a of g.nodes) for (const b of g.nodes) if (a !== b) expect(hit(a, b), `${a.key} × ${b.key}`).toBe(false)
    for (const a of g.zones) for (const b of g.zones) if (a !== b) expect(hit(a, b), `${a.key} × ${b.key}`).toBe(false)
  })
  it('цвета ответов: цель — золотая, перенос — фиолетовый, возврат — жёлтый и без стрелки, обычный — зелёный', () => {
    const tone = key => g.nodes.find(n => n.key === key).tone
    expect(tone('int:both:target')).toBe('gold')
    expect(tone('int:dessert:reason')).toBe('violet')
    expect(tone('int:taste:cheese')).toBe('yellow')
    expect(tone('int:size:large')).toBe('green')
    expect(g.edges.some(e => e.from === 'int:taste:cheese')).toBe(false)
    expect(g.edges.find(e => e.from === 'int:dessert:plainno').to).toBe('why')
    expect(g.edges.find(e => e.from === 'int:bill:thanks').to).toBe('end')
    expect(g.nodes.find(n => n.key === 'int:dessert:plainno').toText).toMatch(/^→ #\d+ why$/)
    expect(g.edges.every(e => /^M/.test(e.d))).toBe(true)
  })
  it('события хода: у целевого — образец Пита и ступени подсказки, у обычного — Мия выбирает сама', () => {
    const ev = id => turnEvents(MIKAFE.turns.find(t => t.id === id)).map(e => `${e.name}: ${e.text}`).join(' | ')
    expect(ev('both')).toMatch(/Пит даёт образец/)
    expect(ev('both')).toMatch(/Почти верно/)
    expect(ev('both')).toMatch(/«I'm trying» → «I'm trying to please ___» → «I'm trying to please both»/)
    expect(ev('drink')).toMatch(/Мия выбирает сама: «I will choose for you. Juice.» → ответ «juice»/)
  })
  it('второй визит — свой холст; недостижимый ход помечен; несуществующий next не роняет граф; неозвученные реплики посчитаны', () => {
    const g2 = buildFinalGraph(MIKAFE, 2)
    expect(g2.nodes.filter(n => n.kind === 'ask').map(n => n.turnId)).toEqual(['drinks', 'both2', 'bigcake', 'bye'])
    const d = patchTurn(MIKAFE, 1, 'drink', { next: 'nowhere' })
    const bad = buildFinalGraph(d, 1)
    expect(bad.edges.some(e => e.missing)).toBe(true)
    expect(bad.nodes.filter(n => n.kind === 'ask' && n.lost).length).toBeGreaterThan(0)
    expect(g.nodes.find(n => n.key === 'ask:order').unvoiced).toBe(4)
    expect(g.nodes.find(n => n.key === 'int:size:small').answer).toBe('small')
    expect(targetsOf([{ if: { counter: 'x', gte: 2 }, goto: 'a' }, 'b'])).toEqual(['a', 'b'])
  })
})

describe('подпись ответа на ноде', () => {
  it('шаблон показан простыми словами', () => {
    expect(plainAnswer('(a)? (large|big) (one)? (please)?')).toBe('large')
    expect(plainAnswer('(half and half|both) (please)?')).toBe('half and half')
    expect(plainAnswer('no (thanks|thank you)?')).toBe('no')
  })
})

describe('холст финала: правки', () => {
  it('правка не трогает исходный диалог; пустое значение убирает поле', () => {
    const frozen = JSON.stringify(MIKAFE)
    const d = patchIntent(MIKAFE, 1, 'both', 'justno', { retry: false, react: [{ text: 'Hm.', ru: 'Хм.' }] })
    expect(JSON.stringify(MIKAFE)).toBe(frozen)
    const it2 = d.turns.find(t => t.id === 'both').intents.find(i => i.id === 'justno')
    expect('retry' in it2).toBe(false)
    expect(it2.react[0].text).toBe('Hm.')
    expect(patchTurn(MIKAFE, 1, 'drink', { pickIntent: '' }).turns.find(t => t.id === 'drink').pickIntent).toBeUndefined()
  })
  it('новый ход встаёт в цепочку, удаление возвращает стрелки на место — диалог остаётся без ошибок', () => {
    const { dialog: d, id } = addTurn(MIKAFE, 1, 'size')
    expect(d.turns.map(t => t.id).slice(1, 4)).toEqual(['size', id, 'taste'])
    expect(d.turns.find(t => t.id === 'size').next).toBe(id)
    expect(d.turns.find(t => t.id === id).next).toBe('taste')
    expect(errors(d)).toEqual([])
    const back = removeTurn(d, 1, id)
    expect(back.turns.find(t => t.id === 'size').next).toBe('taste')
    expect(validateDialog(back)).toEqual([])
  })
  it('переименование хода меняет все стрелки и старт; занятое имя не принимается', () => {
    const d = renameTurn(MIKAFE, 1, 'recall', 'again')
    expect(d.turns.find(t => t.id === 'dessert').intents.find(i => i.id === 'reason').next).toBe('again')
    expect(validateDialog(d)).toEqual([])
    expect(renameTurn(MIKAFE, 1, 'order', 'first').start).toBe('first')
    expect(renameTurn(MIKAFE, 1, 'order', 'size').start).toBe('order')
    expect(setStart(MIKAFE, 1, 'size').start).toBe('size')
  })
  it('ответы: добавить, переименовать (pickIntent едет следом), убрать; последний ответ хода не удаляется', () => {
    const { dialog: d, id } = addIntent(MIKAFE, 1, 'drink')
    expect(d.turns.find(t => t.id === 'drink').intents.map(i => i.id)).toEqual(['cola', 'juice', id])
    expect(renameIntent(d, 1, 'drink', 'juice', 'sok').turns.find(t => t.id === 'drink').pickIntent).toBe('sok')
    expect(removeIntent(d, 1, 'drink', id).turns.find(t => t.id === 'drink').intents).toHaveLength(2)
    expect(removeIntent(MIKAFE, 1, 'order', 'pizza').turns[0].intents).toHaveLength(1)
  })
  it('второй сценарий: правки идут в revisit, первый не меняется; заготовка второго сценария проходит проверку без ошибок', () => {
    const d = patchTurn(MIKAFE, 2, 'bye', { label: 'про прощание' })
    expect(d.revisit.turns.find(t => t.id === 'bye').label).toBe('про прощание')
    expect(d.turns).toEqual(MIKAFE.turns)
    const bare = addRevisit(removeRevisit(MIKAFE))
    expect(bare.revisit.turns.map(t => t.id)).toEqual(['again', 'bye'])
    expect(errors(bare)).toEqual([])
    expect(addRevisit(MIKAFE)).toBe(MIKAFE)
    const m = patchMeta(MIKAFE, 2, { brief: 'Сегодня чай' })
    expect(m.revisit.brief.ru).toBe('Сегодня чай')
    expect(patchMeta(MIKAFE, 1, { brief: 'Пицца', title: 'Кафе' })).toMatchObject({ title: 'Кафе', scene: { brief: { ru: 'Пицца' } } })
  })
})
