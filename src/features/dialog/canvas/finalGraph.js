// Холст финала-диалога (вкладка «Финал» канваса): из JSON pit-dialog собирает ноды, рамки ходов и связи с готовыми координатами. Раскладка — как у классического холста урока:
// сцена идёт слева направо, ход = рамка с номером (#1, #2…): слева синяя нода «Мия спрашивает», под ней узкая красная «События», справа ноды ответов ученика (#1.1, #1.2…:
// зелёная — обычный, золотая — целевая фраза, фиолетовая — перенос, жёлтая — возврат: ход не двигается). Связи идут от ответа к вопросу следующего хода той же схемной
// разводкой, что и на холсте урока (canvasLinePath.js). Чистые функции, без React и без DOM.
import { asList, linesOf } from '../engine/dialogLines.js'
import { hintChunk, MAX_LEVEL } from '../engine/dialogHints.js'
import { isGoalTurn, FALLBACK_LINES } from '../engine/dialogDirector.js'
import { voiceKey, spokenText } from '../dialogVoice.js'
import { connectionPath } from '../../canvas/canvasLinePath.js'

export const SIZE = { askW: 270, askH: 124, evH: 46, intW: 270, intH: 96, gapX: 40, gapY: 12, pad: 14, head: 30, colGap: 150, rowGap: 44, endW: 170, endH: 46 }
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

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export const plainAnswer = say => String(say ?? '').replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim()

export const toneOf = intent => (intent.target ? 'gold' : intent.transfer ? 'violet' : intent.retry ? 'yellow' : 'green')

/** Порядок ходов: глубина хода от старта (самый длинный путь — ход встаёт правее всех, кто в него ведёт) и логический номер. Недостижимые — в конце, с пометкой lost */
export function orderTurns(part) {
  const byId = new Map(part.turns.map(t => [t.id, t]))
  const kids = t => ((t.intents ?? []).some(i => !i.retry) ? t.intents.filter(i => !i.retry).flatMap(i => targetsOf(i.next ?? t.next)) : targetsOf(t.next)).map(id => byId.get(id)).filter(Boolean)
  const level = new Map()
  const found = []
  const walk = (t, depth, path) => {
    if (path.includes(t)) return // петля: назад не углубляемся
    if (!found.includes(t)) found.push(t)
    if ((level.get(t) ?? -1) >= depth) return
    level.set(t, depth)
    for (const k of kids(t)) walk(k, depth + 1, [...path, t])
  }
  const start = byId.get(part.start)
  if (start) walk(start, 0, [])
  const reached = [...found].sort((a, b) => level.get(a) - level.get(b))
  const last = reached.length ? level.get(reached.at(-1)) + 1 : 0
  const lost = part.turns.filter(t => !found.includes(t))
  return [...reached.map(t => ({ turn: t, lost: false, level: level.get(t) })), ...lost.map(t => ({ turn: t, lost: true, level: last }))].map((o, i) => ({ ...o, num: i + 1 }))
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

const box = n => ({ left: n.x, right: n.x + n.w, top: n.y, bottom: n.y + n.h })

/**
 * @param dialog JSON pit-dialog; visit 1|2; voice — карта озвучки
 * @returns {{ nodes, zones, edges, width, height }} nodes: { key, kind: 'ask'|'events'|'intent'|'end', seq, turnId, intentId, x, y, w, h, tone, ... }; zones — рамки ходов с номером
 */
export function buildFinalGraph(dialog, visit = 1, voice = {}) {
  const part = visitPart(dialog, visit)
  const order = orderTurns(part)
  const nodes = []
  const zones = []
  const outs = []
  const askOf = new Map()
  const numOf = new Map(order.map(o => [o.turn.id, o.num]))
  const toText = to => to.map(t => (t === 'end' ? 'конец' : `#${numOf.get(t) ?? '?'} ${t}`)).join(', ')
  const zoneW = SIZE.pad * 2 + SIZE.askW + SIZE.gapX + SIZE.intW
  const colY = new Map()
  for (const { turn, lost, level, num } of order) {
    const intents = turn.intents ?? []
    const x = level * (zoneW + SIZE.colGap)
    const y = colY.get(level) ?? 0
    const inner = Math.max(SIZE.askH + SIZE.gapY + SIZE.evH, intents.length * (SIZE.intH + SIZE.gapY) - SIZE.gapY)
    const h = SIZE.head + inner + SIZE.pad
    zones.push({ key: `zone:${turn.id}`, turnId: turn.id, num, label: turn.label ?? '', role: turn.role ?? '', lost, x, y, w: zoneW, h })
    const top = y + SIZE.head
    const ask = { key: `ask:${turn.id}`, kind: 'ask', seq: `${num}`, turnId: turn.id, x: x + SIZE.pad, y: top, w: SIZE.askW, h: SIZE.askH, turn, lost, start: turn.id === part.start, unvoiced: unvoiced(turn, FIELDS_TURN, voice) }
    askOf.set(turn.id, ask)
    nodes.push(ask, { key: `ev:${turn.id}`, kind: 'events', seq: `${num}`, turnId: turn.id, x: x + SIZE.pad, y: top + SIZE.askH + SIZE.gapY, w: SIZE.askW, h: SIZE.evH, events: turnEvents(turn) })
    intents.forEach((it, i) => {
      const to = it.retry ? [] : targetsOf(it.next ?? turn.next)
      const n = { key: `int:${turn.id}:${it.id}`, kind: 'intent', seq: `${num}.${i + 1}`, turnId: turn.id, intentId: it.id, x: x + SIZE.pad + SIZE.askW + SIZE.gapX, y: top + i * (SIZE.intH + SIZE.gapY), w: SIZE.intW, h: SIZE.intH, intent: it, tone: toneOf(it), to, toText: toText(to), unvoiced: unvoiced(it, FIELDS_INTENT, voice) }
      nodes.push(n)
      for (const t of to) outs.push({ from: n, to: t })
    })
    colY.set(level, y + h + SIZE.rowGap)
  }
  const cols = order.length ? Math.max(...order.map(o => o.level)) + 1 : 0
  const end = { key: 'end', kind: 'end', x: cols * (zoneW + SIZE.colGap), y: SIZE.head, w: SIZE.endW, h: SIZE.endH }
  nodes.push(end)
  const boxes = nodes.map(box)
  const edges = outs.map((o, i) => {
    const target = o.to === 'end' ? end : askOf.get(o.to)
    if (!target) return { from: o.from.key, to: o.to, tone: o.from.tone, missing: true, d: '' } // ход, которого нет: связи нет, нода показывает ошибку
    const x1 = o.from.x + o.from.w, y1 = o.from.y + o.from.h / 2, x2 = target.x, y2 = target.y + Math.min(target.h / 2, 28)
    return { from: o.from.key, to: o.to, tone: o.from.tone, x1, y1, x2, y2, d: connectionPath(x1, y1, x2, y2, i, box(target), boxes, box(o.from)) }
  })
  return { nodes, zones, edges, width: end.x + end.w, height: Math.max(end.y + end.h, ...zones.map(z => z.y + z.h), 0) }
}
