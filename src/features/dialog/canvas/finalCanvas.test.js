import { describe, it, expect } from 'vitest'
import { buildFinalGraph, linesFor } from './finalGraph.js'
import { orderTurns, visitPart, turnEvents, targetsOf, plainAnswer, chatBefore, chatAfter } from './finalParts.js'
import { introList, setIntro, patchChat, addChat, removeChat, moveChat, resetIntro, patchGo, patchPit, patchOutro } from './finalChatEdit.js'
import { goLabel, outroText } from '../ui/dialogChatText.js'
import { pitHello } from '../dialogDefaults.js'
import { patchTurn, patchIntent, addTurn, removeTurn, renameTurn, addIntent, removeIntent, renameIntent, addRevisit, removeRevisit, patchMeta, setStart } from './finalEdit.js'
import { validateDialog } from '../engine/dialogModel.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const errors = d => validateDialog(d).filter(p => p.level === 'error')

describe('холст финала: граф из диалога', () => {
  const g = buildFinalGraph(MIKAFE, 1)
  const count = (k, graph = g) => graph.nodes.filter(n => n.kind === k).length
  const node = key => g.nodes.find(n => n.key === key)
  const text = n => n.rows.map(r => r.text).join(' | ')
  it('финал на холсте целиком: чат до кафе, кнопка перехода, мини-чат Пита, ходы с ответами и событиями, чат после кафе', () => {
    expect(count('ask')).toBe(MIKAFE.turns.length)
    expect(count('intent')).toBe(MIKAFE.turns.reduce((n, t) => n + t.intents.length, 0))
    expect(count('chat')).toBe(chatBefore(MIKAFE, 1).messages.length)
    expect([count('go'), count('hello')]).toEqual([1, 1])
    expect(count('event')).toBe(MIKAFE.turns.reduce((n, t) => n + turnEvents(t, MIKAFE).length, 0))
    expect(count('outro')).toBe(chatAfter(MIKAFE).reduce((n, st) => n + st.variants.length, 0))
    expect(g.zones.map(z => z.title).filter(t => /Чат с Питом/.test(t))).toEqual(['Чат с Питом · до кафе', 'Чат с Питом · после кафе'])
  })
  it('ноды чата показывают те же тексты, что увидит ученик, и открывают свою правку', () => {
    const before = chatBefore(MIKAFE, 1)
    expect(text(node('chat:0'))).toContain(before.messages[0].lines?.[0] ?? before.messages[0].text)
    expect(node('chat:1').sel).toEqual({ chat: 1 })
    expect(text(node('go'))).toContain(goLabel(MIKAFE))
    expect(text(node('hello'))).toContain('Нужна помощь? Пиши мне')
    const own = patchPit(patchGo(setIntro(MIKAFE, 1, [{ kind: 'text', text: 'Пошли есть' }]), 'В Микафе'), { hello: 'Я рядом' })
    const g2 = buildFinalGraph(own, 1)
    expect(count('chat', g2)).toBe(1)
    expect(text(g2.nodes.find(n => n.key === 'chat:0'))).toContain('Пошли есть')
    expect(text(g2.nodes.find(n => n.key === 'go'))).toContain('В Микафе')
    expect(text(g2.nodes.find(n => n.key === 'hello'))).toContain('Я рядом')
    const out = g.nodes.find(n => n.sel?.outro === 'phraseSelf')
    expect(text(out)).toContain(outroText(MIKAFE, 'phraseSelf'))
    expect(text(buildFinalGraph(patchOutro(MIKAFE, 'phraseSelf', 'Фраза {фраза} твоя'), 1).nodes.find(n => n.sel?.outro === 'phraseSelf'))).toContain('Фраза {фраза} твоя')
  })
  it('события хода — отдельные ноды: Мия красным, мини-чат Пита бирюзовым; нажатие открывает поле хода или ответа', () => {
    expect(node('ev:both:nearPrompt')).toMatchObject({ tone: 'red', sel: { turnId: 'both', intentId: 'target', field: 'nearPrompt' } })
    expect(node('ev:both:help1')).toMatchObject({ tone: 'teal', sel: { turnId: 'both', field: 'hints' } })
    expect(text(node('ev:both:help2'))).toContain("I'm trying to please ___")
    expect(text(node('ev:both:model'))).toContain("I'm trying to please both")
    expect(node('ev:drink:pick')).toMatchObject({ tone: 'red', sel: { turnId: 'drink', field: 'pick' } })
    expect(text(node('ev:drink:pick'))).toContain('I will choose for you. Juice.')
    expect(g.links.find(l => l.key === 'ev:drink:pick>pick')).toBeTruthy() // стрелка от «Мия выбирает сама» к выбранному ответу
    expect(node('ev:drink:helpPick').tone).toBe('teal')
    expect(node('ev:both:pick')).toBeUndefined() // у хода с целью Мия сама не выбирает
  })
  it('текст не обрезается: длинный текст делает ноду выше', () => {
    expect(linesFor('one two three', 30)).toBe(1)
    expect(linesFor('Welcome to Mikafe. The best cafe in town, obviously. What would you like?', 30)).toBe(3)
    const h = d => buildFinalGraph(d, 1).nodes.find(n => n.key === 'int:size:large').h
    const long = patchIntent(MIKAFE, 1, 'size', 'large', { react: [{ text: 'A large one. Naturally. '.repeat(6), ru: 'Большую. Естественно. '.repeat(6) }] })
    expect(h(long)).toBeGreaterThan(h(MIKAFE) + 80)
  })
  it('связи между частями не проходят под нодами: идут по коридорам между колонками и над сценой', () => {
    const inside = (p, q, n) => { // отрезок p–q (горизонталь или вертикаль) задевает тело ноды
      const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y)
      return x0 < n.x + n.w - 1 && x1 > n.x + 1 && y0 < n.y + n.h - 1 && y1 > n.y + 1
    }
    for (const e of g.edges) for (let i = 0; i + 1 < e.pts.length; i++) for (const n of g.nodes) expect(inside(e.pts[i], e.pts[i + 1], n), `${e.from} → ${e.to} × ${n.key}`).toBe(false)
    expect(g.edges[0]).toMatchObject({ from: 'go', to: 'order' }) // кнопка в чате ведёт в первый ход сцены
    expect(g.bounds.y0).toBeLessThan(0) // дальние связи ушли в коридор над сценой
  })
  it('ходы идут слева направо по сцене и пронумерованы; ответы — #ход.ответ, события — #ход+буква; ноды не налезают друг на друга', () => {
    const order = orderTurns(visitPart(MIKAFE))
    expect(order.map(o => `${o.num}:${o.turn.id}`).slice(0, 5)).toEqual(['1:order', '2:size', '3:taste', '4:both', '5:drink'])
    expect(order.some(o => o.lost)).toBe(false)
    const lv = id => order.find(o => o.turn.id === id).level
    expect(lv('why')).toBe(lv('bigbill')) // ветки одного шага стоят в одной колонке
    expect(lv('recall')).toBeGreaterThan(lv('why')) // ход встаёт правее всех, кто в него ведёт
    expect(lv('bill')).toBe(lv('recall') + 1)
    expect(node('int:size:small').seq).toBe('#2.2')
    expect(node('ev:size:rephrase').seq).toBe('#2а')
    expect([node('chat:0').seq, node('ask:order').seq]).toEqual(['Ч1', '#1'])
    expect(g.zones.filter(z => z.turnId).map(z => z.num)).toEqual(order.map(o => o.num))
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
    for (const a of g.nodes) for (const b of g.nodes) if (a !== b) expect(hit(a, b), `${a.key} × ${b.key}`).toBe(false)
    for (const a of g.zones) for (const b of g.zones) if (a !== b) expect(hit(a, b), `${a.key} × ${b.key}`).toBe(false)
    for (const n of g.nodes) { const z = g.zones.find(zz => n.x >= zz.x && n.x + n.w <= zz.x + zz.w && n.y >= zz.y && n.y + n.h <= zz.y + zz.h); expect(z, `${n.key} вне рамки`).toBeTruthy() }
  })
  it('цвета ответов: цель — золотая, перенос — фиолетовый, возврат — жёлтый и без стрелки, обычный — зелёный; последний ход ведёт в чат после кафе', () => {
    expect(node('int:both:target').tone).toBe('gold')
    expect(node('int:dessert:reason').tone).toBe('violet')
    expect(node('int:taste:cheese').tone).toBe('yellow')
    expect(node('int:size:large').tone).toBe('green')
    expect(g.edges.some(e => e.from === 'int:taste:cheese')).toBe(false)
    expect(g.edges.find(e => e.from === 'int:dessert:plainno').to).toBe('why')
    expect(g.edges.find(e => e.from === 'int:bill:thanks')).toMatchObject({ to: 'end' })
    expect(text(node('int:bill:thanks'))).toContain('→ чат после кафе')
    expect(text(node('int:dessert:plainno'))).toMatch(/→ #\d+ why/)
    expect(g.edges.every(e => /^M/.test(e.d))).toBe(true)
  })
  it('события хода — настоящие реплики по лестнице режиссёра: у целевого образец Пита и три ступени, у обычного Мия выбирает сама', () => {
    const ev = id => turnEvents(MIKAFE.turns.find(t => t.id === id), MIKAFE)
    expect(ev('both').map(e => e.ev)).toEqual(['rephrase', 'reprompt', 'nearPrompt', 'nearRecast', 'choices', 'model', 'help1', 'help2', 'help3'])
    expect(ev('both').filter(e => e.ev.startsWith('help')).map(e => e.text)).toEqual(["I'm trying", "I'm trying to please ___", "I'm trying to please both"])
    expect(ev('drink').map(e => e.ev)).toEqual(['rephrase', 'reprompt', 'pick', 'helpPick'])
    expect(ev('drink').find(e => e.ev === 'pick')).toMatchObject({ who: 'mia', text: 'I will choose for you. Juice.', pickId: 'juice', own: true })
    const own = turnEvents(MIKAFE.turns.find(t => t.id === 'both'), patchPit(MIKAFE, { tease: { 1: ['Начни так'] } }))
    expect(own.find(e => e.ev === 'help1').ru).toBe('Начни так')
  })
  it('второй визит — свой холст и свой чат до кафе; недостижимый ход помечен; несуществующий next не роняет граф; неозвученные реплики посчитаны', () => {
    const g2 = buildFinalGraph(MIKAFE, 2)
    expect(g2.nodes.filter(n => n.kind === 'ask').map(n => n.turnId)).toEqual(['drinks', 'both2', 'bigcake', 'bye'])
    expect(g2.edges[0]).toMatchObject({ from: 'go', to: 'drinks' })
    const with2 = setIntro(MIKAFE, 2, [{ kind: 'text', text: 'Снова в Микафе' }])
    expect(with2.revisit.intro).toEqual([{ kind: 'text', text: 'Снова в Микафе' }])
    expect(with2.intro).toEqual(MIKAFE.intro)
    expect(buildFinalGraph(with2, 2).nodes.filter(n => n.kind === 'chat').map(text).join()).toContain('Снова в Микафе')
    const d = patchTurn(MIKAFE, 1, 'drink', { next: 'nowhere' })
    const bad = buildFinalGraph(d, 1)
    expect(bad.edges.some(e => e.missing)).toBe(true)
    expect(bad.nodes.filter(n => n.kind === 'ask' && n.lost).length).toBeGreaterThan(0)
    expect(node('ask:order').unvoiced).toBe(1)
    expect(node('ev:order:reprompt').unvoiced).toBe(1)
    expect(text(node('int:size:small'))).toContain('small')
    expect(targetsOf([{ if: { counter: 'x', gte: 2 }, goto: 'a' }, 'b'])).toEqual(['a', 'b'])
  })
})

describe('холст финала: правка чата вокруг сцены', () => {
  it('сообщения до кафе: правка, добавление, порядок, удаление, возврат к стандартным; исходный диалог не меняется', () => {
    const frozen = JSON.stringify(MIKAFE)
    const n = introList(MIKAFE, 1).length
    const d = addChat(MIKAFE, 1, 0)
    expect(d.intro).toHaveLength(n + 1)
    expect(d.intro[1]).toEqual({ kind: 'text', text: 'новое сообщение' })
    expect(patchChat(d, 1, 1, { kind: 'voice', text: 'Слушай' }).intro[1]).toEqual({ kind: 'voice', text: 'Слушай' })
    expect(moveChat(d, 1, 1, -1).intro[0]).toEqual({ kind: 'text', text: 'новое сообщение' })
    expect(removeChat(d, 1, 1).intro).toHaveLength(n)
    expect(removeChat(setIntro(MIKAFE, 1, [{ kind: 'text', text: 'a' }]), 1, 0).intro).toHaveLength(1) // последнее не удаляется
    expect(introList(resetIntro(setIntro(MIKAFE, 1, [{ kind: 'text', text: 'a' }]), 1), 1)).toEqual(introList({ ...MIKAFE, intro: undefined }, 1))
    expect(JSON.stringify(MIKAFE)).toBe(frozen)
    expect(errors(d)).toEqual([])
  })
  it('кнопка, мини-чат и разбор: пустое значение возвращает стандартное и не оставляет мусора в JSON', () => {
    expect(patchGo(MIKAFE, 'В кафе').scene.go).toBe('В кафе')
    expect('go' in patchGo(patchGo(MIKAFE, 'В кафе'), '').scene).toBe(false)
    const p = patchPit(MIKAFE, { hello: 'Я тут', tease: { 2: ['Почти', ' '] } })
    expect(p.pit).toEqual({ hello: 'Я тут', tease: { 2: ['Почти'] } })
    expect(pitHello(p)).toBe('Я тут')
    expect('pit' in patchPit(patchPit(p, { hello: '' }), { tease: { 2: [] } })).toBe(false)
    const o = patchOutro(MIKAFE, 'back', 'Ну как?')
    expect(outroText(o, 'back')).toBe('Ну как?')
    expect('outro' in patchOutro(o, 'back', '')).toBe(false)
    expect(outroText(patchOutro(MIKAFE, 'helpSome', 'Звал меня {сколько}'), 'helpSome', { сколько: '2 раза' })).toBe('Звал меня 2 раза')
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
