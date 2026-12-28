// Обход режиссёра сцены без интерфейса: все состояния, достижимые любыми действиями ученика (ответы, пилюли, мимо, молчание, отсчёт тишины, помощь, переспрос).
// Для тестов (walk*.test.js). Одинаковые по последствиям состояния склеиваются (stateKey) — поэтому обход конечен.
import { beginDialog, hear, idleNudge, repeatAsk, askHelp, turnOf } from '../engine/dialogDirector.js'
import { nudgeOptions } from '../engine/dialogNudge.js'
import { isParts } from '../engine/dialogParts.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { orderText } from '../ui/dialogOrderText.js'
import { boughtOf } from '../engine/dialogBought.js'
import { hintsUsed } from '../engine/dialogStars.js'

export const COMMON = ['', 'banana rocket', 'sorry', 'yes', 'no', 'i do not know', 'thanks', 'pit help']
const broken = text => text.replace(/trying/i, 'try') // «почти верно»: целевая фраза с неверной формой

const KINDS = new WeakMap()
/** Из ответов с одинаковыми последствиями (куда ведут, счётчики, покупка, отметки просьбы, повтор) — по два представителя (два — чтобы увидеть «это уже говорили»).
 *  Что КАЖДЫЙ ответ хода узнаётся по своему эталону, проверяется отдельно (walkStatic.test.js) */
export function intentsToTry(dialog, turn) {
  if (KINDS.has(turn)) return KINDS.get(turn)
  const steps = dialog.scene?.brief?.steps ?? [], count = new Map()
  const out = (turn.intents ?? []).filter(it => {
    const marks = steps.map(s => `${+!!s.got?.includes(it.id)}${+!!s.fail?.includes(it.id)}`)
    const kind = JSON.stringify([!!it.retry, it.next ?? null, it.counter ?? null, !!it.buy, !!it.target, !!it.transfer, !!it.fresh, marks, !!dialog.wish?.intents?.includes(it.id)])
    const n = count.get(kind) ?? 0
    count.set(kind, n + 1)
    return n < 2
  })
  KINDS.set(turn, out)
  return out
}

/** Всё, что ученик может сделать на этом ходу: [{ kind, text }] */
export function actionsOf(dialog, state) {
  const turn = turnOf(dialog, state.turnId)
  const out = COMMON.map(text => ({ kind: 'say', text }))
  const seen = new Set(COMMON)
  const add = text => { if (text && !seen.has(text)) { seen.add(text); out.push({ kind: 'say', text }) } }
  for (const it of intentsToTry(dialog, turn)) { add(it.ideal); if (it.target && it.ideal) add(broken(it.ideal)) }
  if (state.nudged?.[turn.id]) for (const o of nudgeOptions(turn, isParts(dialog), dialog.lesson, state.model?.[turn.id])?.items ?? []) if (!o.stem) add(o.full ?? o.text)
  return [...out, { kind: 'idle' }, { kind: 'repeat' }, { kind: 'help' }]
}

export function step(dialog, state, a) {
  if (a.kind === 'idle') return idleNudge(state, dialog)
  if (a.kind === 'repeat') return repeatAsk(state, dialog)
  if (a.kind === 'help') return askHelp(state, dialog)
  return hear(state, dialog, a.text)
}

export const label = a => (a.kind === 'say' ? (a.text === '' ? '(тишина)' : a.text) : `(${a.kind})`)

const foldTries = n => (n < 3 ? n : 3 + (n % 2)) // дальше третьей неудачи различается только чётность (переспросы по очереди)
const BOUGHT = new WeakMap()
const BUYS = dialog => BOUGHT.get(dialog) ?? BOUGHT.set(dialog, new Set(dialog.turns.flatMap(t => t.intents ?? []).filter(i => i.buy).map(i => i.id))).get(dialog)
const AHEAD = new WeakMap()
/** Подстановки, о которых ещё могут спросить (ходы впереди): сказанные причины прошлых ходов, которых дальше нет, на будущее не влияют */
function fillersAhead(dialog, from) {
  const cache = AHEAD.get(dialog) ?? AHEAD.set(dialog, new Map()).get(dialog)
  if (cache.has(from)) return cache.get(from)
  const seen = new Set(), queue = [from], out = new Set()
  const targets = r => (Array.isArray(r) ? r.flatMap(x => targets(x.goto)) : r && r !== 'end' ? [r] : [])
  while (queue.length) {
    const id = queue.pop(), turn = turnOf(dialog, id)
    if (!turn || seen.has(id)) continue
    seen.add(id)
    for (const it of turn.intents ?? []) { if (it.fresh) it.fillers?.forEach(f => out.add(f)); queue.push(...targets(it.next ?? turn.next)) }
    queue.push(...targets(turn.next))
  }
  cache.set(from, out)
  return out
}

/** Ключ состояния: всё, что ещё может повлиять на дальнейшее и на итог. Принятые ответы (got) — по их последствиям: галочки просьбы и текст о заказе */
export function stateKey(dialog, s) {
  const t = s.turnId
  const got = s.got ?? []
  const steps = briefSteps(dialog, got, t, s.done) ?? []
  const hits = ['target', 'transfer'].map(role => { const h = s.targetHits.find(x => x.role === role); return h ? Math.min(h.help, 1) : null }) // разбор берёт первое попадание роли
  const bought = boughtOf(dialog, got)
  return JSON.stringify([
    t, s.done, foldTries(s.attempts[t] ?? 0), !!s.rephrased[t], Math.min(s.helpLevel[t] ?? 0, 1), !!s.nudged?.[t], !!s.model?.[t], s.confirm?.intent ?? null,
    Object.entries(s.counters).map(([k, v]) => [k, Math.min(v, 2)]).sort(), (s.said ?? []).filter(f => fillersAhead(dialog, t).has(f)).sort(), Math.min(hintsUsed(s), 2), hits,
    steps.map(x => (x.done ? 1 : x.failed ? 2 : 0)), orderText({ got: got.filter(id => !BUYS(dialog).has(id)).sort(), chosen: s.chosen }, dialog, { done: 'd', missed: 'm {что} {заказ}', chosen: 'c' }), Math.min(bought.length, 2), !!s.assisted.length,
  ])
}

/** Обход в ширину. onEdge(from, action, res, path) — каждое действие из каждого состояния; path(node) — путь ответов от начала */
export function walk(dialog, { onEdge = () => {}, limit = 150000 } = {}) {
  const first = beginDialog(dialog)
  const nodes = [{ id: 0, state: { ...first.state, log: [] }, parent: null, action: null, next: new Set() }]
  const index = new Map([[stateKey(dialog, nodes[0].state), 0]])
  const path = node => { const out = []; for (let n = node; n?.parent != null; n = nodes[n.parent]) out.unshift(n.action); return out }
  let edges = 0
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    if (node.state.done) continue
    for (const a of actionsOf(dialog, node.state)) {
      const res = step(dialog, node.state, a)
      res.state.log = []
      edges++
      onEdge(node, a, res, () => [...path(node), a])
      const key = stateKey(dialog, res.state)
      let to = index.get(key)
      if (to === undefined) {
        if (nodes.length >= limit) return { nodes, edges, path, cut: true }
        to = nodes.length
        index.set(key, to)
        nodes.push({ id: to, state: res.state, parent: i, action: a, next: new Set() })
      }
      node.next.add(to)
    }
  }
  return { nodes, edges, path, cut: false }
}

/** Состояния, из которых до конца сцены не дойти никакими действиями */
export function deadEnds(nodes) {
  const back = nodes.map(() => [])
  for (const n of nodes) for (const to of n.next) back[to].push(n.id)
  const ok = new Set(nodes.filter(n => n.state.done).map(n => n.id))
  const queue = [...ok]
  while (queue.length) for (const from of back[queue.pop()]) if (!ok.has(from)) { ok.add(from); queue.push(from) }
  return nodes.filter(n => !ok.has(n.id))
}
