import { describe, it, expect } from 'vitest'
import { dialogToNodes } from './finalNodes.js'
import { nodeSummary } from './finalNodeModel.js'
import { nodesToDialog, chatChain } from './finalNodesCompile.js'
import { FINAL_NODE_TYPES } from '../../canvas/nodeTypes.js'
import { plainAnswer, chatBefore, chatAfter } from './finalParts.js'
import { patchGo, patchPit, patchOutro } from './finalChatEdit.js'
import { outroText } from '../ui/dialogChatText.js'
import { pitHello } from '../dialogDefaults.js'
import { patchTurn, patchIntent, addTurn, removeTurn, renameTurn, addIntent, removeIntent, renameIntent, addRevisit, removeRevisit, patchMeta, setStart } from './finalEdit.js'
import { validateDialog } from '../engine/dialogModel.js'
import { MIKAFE as BASE } from '../engine/mikafeSample.js'

// Чат до сцены у теста — свой, из нескольких сообщений разных видов (стандартное вступление теперь один видео-кружок): проверяем цепочку нод и её сборку обратно
const MIKAFE = { ...BASE, intro: [{ kind: 'circle', lines: ['привет, это Пит'] }, 'Сегодня заказываешь пиццу', { kind: 'voice', text: 'нажимаешь на микрофон и говоришь' }, { kind: 'rules' }, 'удачи'] }
import { beginDialog, askHelp } from '../engine/dialogDirector.js'

const errors = d => validateDialog(d).filter(p => p.level === 'error')

describe('холст финала: диалог раскладывается в настоящие ноды урока', () => {
  const { nodes, zones } = dialogToNodes(MIKAFE, 1)
  const by = key => nodes.find(n => n.key === key)
  const count = t => nodes.filter(n => n.type === t).length
  const thenOf = (n, kind) => n.triggers.filter(t => t.if === kind).map(t => t.then)
  it('формат ноды — как у урока: id, seq, x, y, size, type, triggers[{ id, if, then }], typeData; номера идут по связям', () => {
    for (const n of nodes) expect(Object.keys(n)).toEqual(expect.arrayContaining(['id', 'seq', 'x', 'y', 'size', 'type', 'triggers', 'typeData']))
    expect(new Set(nodes.map(n => n.id)).size).toBe(nodes.length)
    expect(new Set(nodes.map(n => n.seq)).size).toBe(nodes.length)
    const ids = new Set(nodes.map(n => n.id))
    for (const n of nodes) for (const t of n.triggers) if (t.then) expect(ids.has(t.then), `${n.key} → ${t.then}`).toBe(true)
    expect(by('chat:0').seq).toBe(1)
  })
  it('чат Пита до сцены — обычные ноды урока, связаны триггерами и приходят в кнопку; кнопка ведёт в первый ход', () => {
    const msgs = chatBefore(MIKAFE, 1).messages
    expect(msgs.map((m, i) => by(`chat:${i}`).type)).toEqual(msgs.map(m => ({ voice: 'audio', circle: 'circle', rules: 'system' }[m.kind] ?? 'text')))
    expect(FINAL_NODE_TYPES.map(t => t.value)).toEqual(expect.arrayContaining(nodes.map(n => n.type)))
    expect(by('chat:1').typeData.text.content).toBe(msgs[1].text)
    expect(by('chat:0').triggers[0]).toMatchObject({ if: 'played', then: 'chat:1' })
    expect(by(`chat:${msgs.length - 1}`).triggers[0].then).toBe('go')
    expect(thenOf(by('go'), 'dlg_tap')).toEqual(['ask:order'])
    expect(chatChain(nodes, by('go')).map(n => n.key)).toEqual(msgs.map((_, i) => `chat:${i}`))
  })
  it('ход: «Мия спрашивает» с выходом на каждый ответ и на каждое событие; события и мини-чат Пита — отдельные ноды', () => {
    expect(count('dlg_ask')).toBe(MIKAFE.turns.length)
    expect(count('dlg_say')).toBe(MIKAFE.turns.reduce((n, t) => n + t.intents.length, 0))
    expect(count('dlg_pit')).toBe(MIKAFE.turns.filter(t => !t.intents.some(i => i.ideal)).length) // только у ходов без «правильной фразы»
    expect(thenOf(by('ask:size'), 'dlg_answer')).toEqual(['say:size:large', 'say:size:small', 'say:size:bothsizes'])
    expect(by('ask:drink').triggers.map(t => t.if)).toEqual(['dlg_silent', 'dlg_miss1', 'dlg_miss2', 'dlg_help', 'dlg_answer', 'dlg_answer'])
    expect(by('mia:drink:pick').typeData.dlg_mia).toMatchObject({ auto: false, lines: [{ text: 'I will choose for you. Juice.' }] })
    expect(thenOf(by('mia:drink:pick'), 'dlg_pickto')).toEqual(['say:drink:juice'])
    expect(thenOf(by('ask:both'), 'dlg_miss3')).toEqual(['help:both:3']) // третий промах в ходе с целью: образец даёт Пит
    expect(thenOf(by('ask:both'), 'dlg_help')).toEqual(['help:both:1'])
    expect([1, 2, 3].map(l => by(`help:both:${l}`)).map(n => [n.type, n.typeData.audio.text, n.triggers[0].then])).toEqual([['audio', "I'm trying", 'help:both:2'], ['audio', "I'm trying to please ___", 'help:both:3'], ['audio', "I'm trying to please both", null]])
    expect(zones.find(z => z.id === 'zone:pit:both').y).toBeGreaterThan(Math.max(...zones.filter(z => /^zone:(?!pit|before)/.test(z.id)).map(z => z.y + z.height))) // ветка Пита — отдельной полосой под сценой
    expect(by('say:both:target').triggers.map(t => t.if)).toEqual(['dlg_next', 'dlg_near1', 'dlg_near2'])
    expect(by('say:taste:cheese').triggers).toEqual([]) // возврат: ход не двигается
    expect(thenOf(by('say:bill:thanks'), 'dlg_next')).toEqual(['out:back']) // конец сцены → чат после
    expect(count('dlg_outro')).toBe(chatAfter(MIKAFE).length)
  })
  it('свёрнутая нода сцены говорит, что она делает: кто говорит, что именно и что будет потом', () => {
    const text = key => nodeSummary(by(key)).map(r => `${r.who} ${r.text}`.trim()).join(' | ')
    expect(text('mia:order:rephrase')).toBe('Если: Молчит или говорит «sorry?» | Мия A pizza, I suppose? What can I get you? | → снова ждёт ответ ученика')
    expect(text('mia:drink:pick')).toMatch(/→ сама выбирает ответ, сцена идёт дальше$/)
    expect(text('say:size:large')).toBe('Ученик large | Мия A large one. Naturally.')
    expect(text('say:both:target')).toMatch(/^Ученик · целевая фраза I'm trying to please both/)
    expect(text('help:both:2')).toBe("Если: зовёт Пита, 2-й раз | Пит в мини-чате · голосовое I'm trying to please ___ | → Мия снова ждёт ответ")
    expect(text('ask:size')).toBe('Мия спрашивает Small or large?')
    expect(nodes.filter(n => (n.type.startsWith('dlg_') && n.type !== 'dlg_go') || n.help).every(n => n.size === 'mini')).toBe(true)
  })
  it('авто-раскладка: ноды не стоят в одной точке, части обведены зонами; сохранённое положение берётся из диалога', () => {
    expect(new Set(nodes.map(n => `${n.x}:${n.y}`)).size).toBe(nodes.length)
    expect(zones.map(z => z.label)).toEqual(expect.arrayContaining(['Чат с Питом · до сцены', 'Ход 1 · про заказ', 'Чат с Питом · после сцены']))
    expect(by('ask:size').x).toBeGreaterThan(by('ask:order').x)
    const moved = nodes.map(n => (n.key === 'ask:size' ? { ...n, x: 5000, y: 77, size: 'mini' } : n))
    const d = nodesToDialog(MIKAFE, 1, moved)
    expect(d.canvas.v1.pos['ask:size']).toEqual([5000, 77, 'mini'])
    expect(dialogToNodes(d, 1).nodes.find(n => n.key === 'ask:size')).toMatchObject({ x: 5000, y: 77, size: 'mini' })
    expect(dialogToNodes(MIKAFE, 2).nodes.filter(n => n.type === 'dlg_ask').map(n => n.key)).toEqual(['ask:drinks', 'ask:both2', 'ask:bigcake', 'ask:bye'])
  })
})

describe('холст финала: ноды собираются обратно в диалог', () => {
  const flat = d => (d.turns ?? []).map(t => ({ ...t, next: undefined, intents: t.intents.map(i => ({ ...i, next: i.retry ? undefined : i.next ?? t.next })) }))
  const back = (nodes, base = MIKAFE, visit = 1) => nodesToDialog(base, visit, nodes)
  it('туда и обратно без правок: сцена та же (ходы, ответы, реплики, переходы), стандартный чат в JSON не пишется, ошибок нет', () => {
    // стандартный чат (без своего intro): в JSON он писаться не должен
    const d = back(dialogToNodes(BASE, 1).nodes, BASE)
    expect(flat(d)).toEqual(flat(BASE))
    expect(d.start).toBe(BASE.start)
    expect([d.intro, d.outro, d.pit, d.scene]).toEqual([BASE.intro, BASE.outro, BASE.pit, BASE.scene])
    expect(validateDialog(d)).toEqual(validateDialog(BASE))
    const d2 = back(dialogToNodes(BASE, 2).nodes, BASE, 2)
    expect(flat(d2.revisit)).toEqual(flat(BASE.revisit))
    expect(d2.turns).toEqual(BASE.turns)
  })
  it('правка текста в ноде, своя реплика события, перетянутая связь и подсказка Пита попадают в диалог', () => {
    const { nodes } = dialogToNodes(MIKAFE, 1)
    const edit = (key, fn) => nodes.map(n => (n.key === key ? fn(structuredClone(n)) : n))
    const turn = (d, id) => d.turns.find(t => t.id === id)
    let d = back(edit('ask:order', n => { n.typeData.dlg_ask.ask[0].text = 'Hello. What will it be?'; return n }))
    expect(turn(d, 'order').ask[0].text).toBe('Hello. What will it be?')
    d = back(edit('mia:both:reprompt', n => { n.typeData.dlg_mia = { ...n.typeData.dlg_mia, auto: false, lines: [{ text: 'Why, darling?', ru: 'Почему?' }] }; return n }))
    expect(turn(d, 'both').reprompt).toEqual([{ text: 'Why, darling?', ru: 'Почему?' }])
    d = back(edit('say:size:small', n => { n.triggers[0].then = 'ask:drink'; return n }))
    expect(turn(d, 'size').intents.find(i => i.id === 'small').next).toBe('drink')
    expect(turn(d, 'size').next).toBe('taste')
    d = back(edit('help:both:1', n => { n.typeData.audio.text = 'I am'; return n }))
    expect(turn(d, 'both').hints).toEqual(['I am', '', '']) // стандартные ступени в JSON не пишутся
    expect(turn(d, 'both').hintKinds).toBeUndefined()
    d = back(edit('help:both:2', n => ({ ...n, type: 'text', typeData: { text: { content: n.typeData.audio.text } } }))) // автор сменил тип ноды: Пит ответит текстом
    expect(turn(d, 'both').hintKinds).toEqual(['voice', 'text', 'voice'])
    expect(dialogToNodes(d, 1).nodes.find(n => n.key === 'help:both:2').type).toBe('text')
    const scene = { ...d, start: 'both' } // сцена: ступень, заданная текстом, приходит в мини-чат с пометкой «без голоса»
    const first = askHelp(beginDialog(scene).state, scene)
    const second = askHelp(first.state, scene)
    expect(first.say.find(l => l.kind === 'hint').silent).toBeUndefined()
    expect(second.say.find(l => l.kind === 'hint')).toMatchObject({ text: "I'm trying to please ___", silent: true })
    d = back(edit('mia:drink:pick', n => { n.triggers[0].then = 'say:drink:cola'; return n }))
    expect(turn(d, 'drink').pickIntent).toBeUndefined() // «cola» — первый ответ хода: Мия выберет его и без записи в JSON
    expect(turn(back(edit('mia:order:pick', n => { n.triggers[0].then = 'say:size:large'; return n })), 'order').pickIntent).toBeUndefined() // чужой ответ не принимается
    d = back(edit('go', n => { n.typeData.dlg_go.label = 'В Микафе'; n.typeData.dlg_go.hello = 'Я рядом'; n.triggers[0].then = 'ask:size'; return n }))
    expect([d.scene.go, d.pit.hello, d.start]).toEqual(['В Микафе', 'Я рядом', 'size'])
    d = back(edit('out:goal', n => { n.typeData.dlg_outro.texts.phraseSelf = 'Фраза {фраза} твоя'; return n }))
    expect(d.outro).toEqual({ phraseSelf: 'Фраза {фраза} твоя' })
  })
  it('чат до сцены собирается по связям: правка текста, новая нода в цепочке, отвязанная нода в диалог не попадает', () => {
    const { nodes } = dialogToNodes(MIKAFE, 1)
    const n = chatBefore(MIKAFE, 1).messages.length
    const edited = nodes.map(x => (x.key === 'chat:1' ? { ...x, typeData: { text: { content: 'Сегодня берём пиццу' } } } : x))
    expect(back(edited).intro[1]).toEqual({ kind: 'text', text: 'Сегодня берём пиццу' })
    expect(back(edited).intro).toHaveLength(n)
    const extra = { id: 'new1', seq: 0, x: 0, y: 0, size: 'max', type: 'audio', typeData: { audio: { text: 'удачи' } }, triggers: [{ id: 't', if: 'played', then: 'go' }] }
    const added = [...nodes.map(x => (x.key === `chat:${n - 1}` ? { ...x, triggers: [{ ...x.triggers[0], then: 'new1' }] } : x)), extra]
    expect(back(added).intro.at(-1)).toEqual({ kind: 'voice', text: 'удачи' })
    const cut = nodes.map(x => (x.key === 'chat:0' ? { ...x, triggers: [{ ...x.triggers[0], then: null }] } : x))
    expect(back(cut).intro).toHaveLength(n - 1)
  })
  it('новые ноды с доски: ход и ответ получают имена, удалённый ответ исчезает из хода, диалог остаётся без ошибок', () => {
    const { nodes } = dialogToNodes(MIKAFE, 1)
    const ask = { id: 'u1', seq: 99, x: 0, y: 0, size: 'max', type: 'dlg_ask', typeData: { dlg_ask: { id: '', ask: [{ text: 'Anything else?', ru: 'Что-нибудь ещё?' }] } }, triggers: [{ id: 'a', if: 'dlg_answer', then: 'u2' }] }
    const say = { id: 'u2', seq: 100, x: 0, y: 0, size: 'max', type: 'dlg_say', typeData: { dlg_say: { id: '', say: 'no (thanks)?', react: [{ text: 'Fine.', ru: 'Хорошо.' }] } }, triggers: [{ id: 'b', if: 'dlg_next', then: null }] }
    const wired = [...nodes.map(n => (n.key === 'say:bill:thanks' ? { ...n, triggers: [{ ...n.triggers[0], then: 'u1' }] } : n)), ask, say]
    const d = back(wired)
    const added = d.turns.at(-1)
    expect(added).toMatchObject({ id: `turn${d.turns.length}`, next: 'end', intents: [{ id: 'answer1', say: 'no (thanks)?' }] })
    expect(d.turns.find(t => t.id === 'bill').next).toBe(added.id)
    expect(errors(d)).toEqual([])
    const less = back(nodes.filter(n => n.key !== 'say:size:bothsizes'))
    expect(less.turns.find(t => t.id === 'size').intents.map(i => i.id)).toEqual(['large', 'small'])
    expect(errors(less)).toEqual([])
  })
})

describe('холст финала: правка чата вокруг сцены', () => {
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
