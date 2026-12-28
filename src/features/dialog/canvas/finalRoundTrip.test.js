import { describe, it, expect } from 'vitest'
import { dialogToNodes } from './finalNodes.js'
import { nodesToDialog } from './finalNodesCompile.js'
import { renameTurn } from './finalEdit.js'
import { roundTripProblems } from './finalRoundTripCheck.js'
import { chatBefore } from './finalParts.js'
import { introMessages } from '../ui/dialogChatText.js'
import { nextIds } from '../engine/dialogModel.js'
import { MIKAFE_PARTS as P } from '../engine/mikafeParts.js'
import { MIKAFE } from '../engine/mikafeSample.js'
import { MIKAFE_EASY } from '../engine/mikafeEasy.js'

// Круговой путь холста: диалог → ноды → диалог. Холст не имеет права менять то, чего автор не трогал: любая правка (и просто перетаскивание ноды) пересобирает диалог целиком.
const pass = (d, visit = 1, edit = n => n) => { const { nodes, zones } = dialogToNodes(d, visit); return nodesToDialog(d, visit, edit(nodes), zones) }
const noCanvas = d => { const { canvas: _c, ...rest } = d; return rest }
const turn = (d, id) => d.turns.find(t => t.id === id)

describe('круговой путь холста: образцы возвращаются без потерь', () => {
  for (const [name, d] of [['Микафе (режим частей)', P], ['Микафе (целая фраза)', MIKAFE], ['Микафе (простой)', MIKAFE_EASY]]) {
    it(`${name}: диалог → ноды → диалог равен исходному (кроме положения нод)`, () => {
      const back = pass(d)
      expect(back.turns).toEqual(d.turns)
      expect(noCanvas(back)).toEqual(d)
      expect(Object.keys(back.canvas.v1.pos).length).toBeGreaterThan(d.turns.length)
      if (d.revisit) expect(noCanvas(pass(d, 2))).toEqual(d)
    })
  }
  it('вложенное правило goto: [правила] (салат → прощание по счётчику покупок) остаётся правилом, а не концом сцены', () => {
    const salad = turn(P, 'salad')
    expect(Array.isArray(salad.next[0].goto)).toBe(true)
    const { nodes } = dialogToNodes(P, 1)
    const say = nodes.find(n => n.key === 'say:salad:salad-money')
    expect(say.triggers.filter(t => t.if === 'dlg_next').map(t => [t.rule, t.then])).toEqual([['0.0', 'ask:bye-more'], ['0.1', 'ask:bye'], ['1', 'ask:coffee']])
    const ids = new Set(nodes.map(n => n.id))
    for (const n of nodes) for (const t of n.triggers) if (t.then) expect(ids.has(t.then), `${n.key} → ${t.then}`).toBe(true)
    const moved = pass(P, 1, ns => ns.map(n => (n.key === 'ask:salad' ? { ...n, x: n.x + 300 } : n))) // перетащили ноду — маршрут тот же
    expect(turn(moved, 'salad').next).toEqual(salad.next)
    expect(nextIds(turn(moved, 'salad')).sort()).toEqual(nextIds(salad).sort())
  })
  it('перетянутая связь вложенной ветки попадает в правило; переименование хода меняет и вложенные goto', () => {
    const d = pass(P, 1, ns => ns.map(n => (n.key === 'say:salad:salad-money' ? { ...n, triggers: n.triggers.map(t => (t.rule === '0.1' ? { ...t, then: 'ask:coffee' } : t)) } : n)))
    expect(turn(d, 'salad').intents.find(i => i.id === 'salad-money').next).toEqual([{ if: { counter: 'cola', gte: 1 }, goto: [{ if: { counter: 'buy', gte: 1 }, goto: 'bye-more' }, { goto: 'coffee' }] }, { goto: 'coffee' }])
    expect(turn(d, 'salad').next).toEqual(turn(P, 'salad').next) // остальные ответы хода ведут как раньше
    const r = renameTurn(P, 1, 'bye', 'farewell')
    expect(nextIds(turn(r, 'salad'))).toContain('farewell')
    expect(nextIds(turn(r, 'salad'))).not.toContain('bye')
  })
  it('пустой react: [] и поля реплик, которых нет в ноде (audio), сохраняются; правка поля их не задевает', () => {
    const d = JSON.parse(JSON.stringify(P))
    turn(d, 'order').ask[0].audio = 'ask.mp3'
    const back = pass(d, 1, ns => ns.map(n => (n.key === 'ask:size' ? { ...n, typeData: { dlg_ask: { ...n.typeData.dlg_ask, label: 'про величину' } } } : n)))
    expect(turn(back, 'hello').intents[0].react).toEqual([])
    expect(turn(back, 'order').ask[0].audio).toBe('ask.mp3')
    expect(turn(back, 'size')).toEqual({ ...turn(d, 'size'), label: 'про величину' })
  })
  it('перевод ответа (ru) правится в ноде ответа', () => {
    const back = pass(P, 1, ns => ns.map(n => (n.key === 'say:size:large' ? { ...n, typeData: { dlg_say: { ...n.typeData.dlg_say, ru: 'большую' } } } : n)))
    expect(turn(back, 'size').intents[0]).toEqual({ ...turn(P, 'size').intents[0], ru: 'большую' })
  })
})

describe('круговой путь холста: чат до сцены', () => {
  const own = { ...P, intro: [{ kind: 'circle', lines: ['модуль позади', 'идём за пиццей'] }, { kind: 'text', text: 'Говорить нужно по-английски', tone: 'muted' }, { kind: 'voice', text: 'нажми на микрофон', bare: true }] }
  it('сообщения плеера (задание, вопрос о репетиции) стоят на холсте авто-нодами и в dialog.intro не пишутся', () => {
    const msgs = chatBefore(own, 1).messages
    expect(msgs.filter(m => m.auto).map(m => m.id)).toEqual(['rulesStars', 'ask'])
    const { nodes } = dialogToNodes(own, 1)
    expect(nodes.filter(n => n.type === 'dlg_auto').map(n => [n.key, n.triggers.length])).toEqual([['auto:rulesStars', 0], ['auto:ask', 0]])
    expect(nodes.filter(n => n.key.startsWith('chat:')).map(n => n.triggers[0].then)).toEqual(['chat:1', 'chat:2', 'go']) // цепочка автора идёт мимо авто-нод
    expect(pass(own, 1, ns => ns.filter(n => n.type !== 'dlg_auto')).intro).toEqual(own.intro) // удалили авто-ноды — вступление автора цело
    expect(chatBefore(own, 2).messages.some(m => m.auto)).toBe(false) // второй визит: плеер к своему вступлению ничего не добавляет
  })
  it('N проходов холста с правкой не меняют dialog.intro: копий задания не прибавляется, tone и bare на месте', () => {
    let d = own
    for (let i = 0; i < 4; i++) d = pass(d, 1, ns => ns.map(n => (n.key === 'ask:size' ? { ...n, x: n.x + 10 * (i + 1) } : n)))
    expect(d.intro).toEqual(own.intro)
    expect(introMessages(d).map(m => m.text ?? m.kind)).toEqual(introMessages(own).map(m => m.text ?? m.kind))
    expect(introMessages(d).filter(m => m.id === 'rulesStars')).toHaveLength(1)
  })
  it('правка своего сообщения: в intro только сообщения автора, поля сообщения (tone) остаются', () => {
    const d = pass(own, 1, ns => ns.map(n => (n.key === 'chat:1' ? { ...n, typeData: { text: { ...n.typeData.text, content: 'Только английский' } } } : n)))
    expect(d.intro).toEqual([own.intro[0], { kind: 'text', text: 'Только английский', tone: 'muted' }, own.intro[2]])
    const again = pass(d)
    expect(again.intro).toEqual(d.intro)
  })
  it('стандартный чат без правок в JSON не пишется; правка кружка делает вступление своим — без задания и вопроса', () => {
    expect('intro' in pass(P)).toBe(false)
    const d = pass(P, 1, ns => ns.map(n => (n.key === 'chat:0' ? { ...n, typeData: { circle: { ...n.typeData.circle, lines: ['пошли за пиццей'] } } } : n)))
    expect(d.intro).toEqual([{ kind: 'circle', lines: ['пошли за пиццей'] }])
    expect(pass(pass(d)).intro).toEqual(d.intro)
  })
})

describe('проверка кругового пути для шлюза (scripts/final-gate.mjs)', () => {
  it('образцы холст не меняет; потерю называет по полю', () => {
    for (const d of [P, MIKAFE, MIKAFE_EASY]) expect(roundTripProblems(d)).toEqual([])
    const d = JSON.parse(JSON.stringify(P))
    d.turns.find(t => t.id === 'size').intents[0].next = 'nowhere' // связь в никуда холст превратит в конец сцены
    expect(roundTripProblems(d).map(p => p.path)).toEqual(expect.arrayContaining(['turns[2] «size».intents']))
    expect(roundTripProblems({ ...P, turns: null })[0]).toMatchObject({ level: 'error' })
  })
})
