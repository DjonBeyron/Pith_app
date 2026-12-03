// Холст финала-диалога (вкладка «Финал» канваса): из JSON pit-dialog собирает ноды и стрелки с готовыми координатами. Ход диалога = строка холста:
// слева синяя нода «Мия спрашивает» и под ней красная «События» (тишина, непонятный ответ, почти верно, «Пит, помоги»), справа — по ноде на каждый ожидаемый ответ ученика
// (зелёная — обычный, золотая — целевая фраза, фиолетовая — перенос, жёлтая — возврат: ход не двигается). Стрелки идут от ответа к следующему ходу. Чистые функции, без React и без DOM.
import { asList, linesOf } from '../engine/dialogLines.js'
import { hintChunk, MAX_LEVEL } from '../engine/dialogHints.js'
import { isGoalTurn, FALLBACK_LINES } from '../engine/dialogDirector.js'
import { voiceKey, spokenText } from '../dialogVoice.js'

export const SIZE = { askW: 290, askH: 150, evH: 172, intW: 310, intH: 132, gapX: 48, gapY: 10, rowGap: 46, lane: 9, endH: 44 }
const FIELDS_TURN = ['ask', 'rephrase', 'reprompt', 'choices', 'giveUp', 'pick']
const FIELDS_INTENT = ['react', 'recast', 'nearPrompt', 'nearRecast']

/** Часть диалога для визита: 1 — первый сценарий (dialog.turns), 2 — второй (dialog.revisit) */
export function visitPart(dialog, visit = 1) {
  if (visit === 2) return { start: dialog?.revisit?.start ?? dialog?.revisit?.turns?.[0]?.id ?? null, turns: dialog?.revisit?.turns ?? [], brief: dialog?.revisit?.brief?.ru ?? '' }
  return { start: dialog?.start ?? null, turns: dialog?.turns ?? [], brief: dialog?.scene?.brief?.ru ?? '' }
}

/** Куда ведёт правило next: список id ходов и 'end' (правила со счётчиком раскрываются во все свои goto) */
export function targetsOf(rule) {
  const list = asList(rule).map(r => (typeof r === 'object' && r ? r.goto : r)).map(g => (g == null ? 'end' : g))
  return list.length ? [...new Set(list)] : ['end']
}

export const toneOf = intent => (intent.target ? 'gold' : intent.transfer ? 'violet' : intent.retry ? 'yellow' : 'green')

/** Порядок ходов на холсте: как идёт сцена от старта (в ширину), недостижимые — в конце с пометкой lost */
export function orderTurns(part) {
  const byId = new Map(part.turns.map(t => [t.id, t]))
  const seen = []
  const queue = [part.start]
  while (queue.length) {
    const t = byId.get(queue.shift())
    if (!t || seen.includes(t)) continue
    seen.push(t)
    for (const it of t.intents ?? []) if (!it.retry) queue.push(...targetsOf(it.next ?? t.next))
    if (!(t.intents ?? []).length) queue.push(...targetsOf(t.next))
  }
  return [...seen.map(t => ({ turn: t, lost: false })), ...part.turns.filter(t => !seen.includes(t)).map(t => ({ turn: t, lost: true }))]
}

const first = (list, fallback = '') => linesOf(list)[0]?.text ?? fallback

/** События хода простыми словами — что произойдёт, если ученик ответил не по сценарию (лестница режиссёра dialogDirector.js) */
export function turnEvents(turn) {
  const goal = isGoalTurn(turn)
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  const picked = moving.find(i => i.id === turn.pickIntent) ?? moving[0]
  const near = (turn.intents ?? []).find(i => i.nearPrompt || i.nearRecast)
  const hints = Array.from({ length: MAX_LEVEL }, (_, i) => hintChunk(turn, i + 1)).filter(Boolean)
  return [
    { name: 'Молчит или «sorry?»', text: `Мия спрашивает иначе: «${first(turn.rephrase, first(turn.ask))}»` },
    { name: 'Непонятно, 1-й раз', text: `Мия переспрашивает: «${first(turn.reprompt, FALLBACK_LINES.reprompt)}»` },
    goal
      ? { name: 'Непонятно, 2-й и 3-й раз', text: 'Мия называет варианты, потом Пит даёт образец (огонёк) и сцена идёт дальше' }
      : { name: 'Непонятно, 2-й раз', text: `Мия выбирает сама: «${first(turn.pick, FALLBACK_LINES.softpick)}»${picked ? ` → ответ «${picked.id}»` : ''}` },
    near && { name: 'Почти верно', text: `Сначала «${first(near.nearPrompt, FALLBACK_LINES.nearPrompt)}», потом верная форма от Мии, потом образец Пита` },
    { name: '«Пит, помоги»', text: hints.length ? `Ступени: ${hints.map(h => `«${h}»`).join(' → ')}` : 'Правильной фразы у хода нет: Пит подбадривает, Мия называет варианты' },
  ].filter(Boolean)
}

/** Сколько реплик из списка полей не озвучено (по карте озвучки) */
function unvoiced(obj, fields, voice) {
  let n = 0
  for (const f of fields) for (const l of linesOf(obj[f])) if (!voice[voiceKey(spokenText(l.text))]?.url) n++
  return n
}

/**
 * @param dialog JSON pit-dialog; visit 1|2; voice — карта озвучки
 * @returns {{ nodes: object[], edges: object[], width: number, height: number }} nodes: { key, kind: 'ask'|'events'|'intent'|'end', turnId, intentId, x, y, w, h, tone, ... }
 */
export function buildFinalGraph(dialog, visit = 1, voice = {}) {
  const part = visitPart(dialog, visit)
  const nodes = []
  const intX = SIZE.askW + SIZE.gapX
  const askAt = new Map()
  const outs = []
  let y = 0
  for (const { turn, lost } of orderTurns(part)) {
    const intents = turn.intents ?? []
    const leftH = SIZE.askH + SIZE.gapY + SIZE.evH
    const rightH = intents.length * (SIZE.intH + SIZE.gapY) - SIZE.gapY
    nodes.push({ key: `ask:${turn.id}`, kind: 'ask', turnId: turn.id, x: 0, y, w: SIZE.askW, h: SIZE.askH, turn, lost, start: turn.id === part.start, unvoiced: unvoiced(turn, FIELDS_TURN, voice) })
    nodes.push({ key: `ev:${turn.id}`, kind: 'events', turnId: turn.id, x: 0, y: y + SIZE.askH + SIZE.gapY, w: SIZE.askW, h: SIZE.evH, events: turnEvents(turn) })
    askAt.set(turn.id, y)
    intents.forEach((it, i) => {
      const iy = y + i * (SIZE.intH + SIZE.gapY)
      const to = it.retry ? [] : targetsOf(it.next ?? turn.next)
      nodes.push({ key: `int:${turn.id}:${it.id}`, kind: 'intent', turnId: turn.id, intentId: it.id, x: intX, y: iy, w: SIZE.intW, h: SIZE.intH, intent: it, tone: toneOf(it), to, unvoiced: unvoiced(it, FIELDS_INTENT, voice) })
      for (const t of to) outs.push({ from: `int:${turn.id}:${it.id}`, to: t, tone: toneOf(it), y: iy + SIZE.intH / 2 })
    })
    y += Math.max(leftH, rightH) + SIZE.rowGap
  }
  const endY = y
  nodes.push({ key: 'end', kind: 'end', x: 0, y: endY, w: SIZE.askW, h: SIZE.endH })
  const laneX0 = intX + SIZE.intW + 18
  const edges = outs.map((o, i) => {
    const ty = o.to === 'end' ? endY : askAt.get(o.to)
    if (ty == null) return { ...o, missing: true, d: '' } // ход, которого нет: стрелки нет, нода показывает ошибку
    const lx = laneX0 + i * SIZE.lane
    const ax = SIZE.askW / 2 + ((i % 7) - 3) * 10 // стрелки в один ход входят рядом, а не в одну точку
    return { ...o, d: `M ${intX + SIZE.intW} ${o.y} H ${lx} V ${ty - 16} H ${ax} V ${ty - 2}`, ax, ay: ty - 2 }
  })
  return { nodes, edges, width: laneX0 + Math.max(outs.length, 1) * SIZE.lane + 12, height: endY + SIZE.endH + 12 }
}
