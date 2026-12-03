// Холст финала-диалога (вкладка «Финал» канваса): из JSON pit-dialog собирает ноды, рамки ходов и связи с готовыми координатами. Сцена идёт слева направо.
// Нод всего два вида (плюс «Старт» и «Конец»): синяя «Мия спрашивает» (#3) — вопрос, перевод, картинки и прямо в ней «Если ответ не по сценарию» (тишина, непонятный ответ,
// почти верно, «Пит, помоги»); справа от неё ответы ученика (#3.1, #3.2…: зелёный — обычный, золотой — целевая фраза, фиолетовый — перенос, жёлтый — возврат: ход не двигается).
// Текст в нодах не обрезается: высота ноды считается по длине текста (linesFor). Связи идут только по свободным коридорам между колонками и над сценой — под ноды не ныряют,
// поэтому разрывов нет. Чистые функции, без React и без DOM.
import { asList, linesOf } from '../engine/dialogLines.js'
import { hintChunk, MAX_LEVEL } from '../engine/dialogHints.js'
import { isGoalTurn, FALLBACK_LINES } from '../engine/dialogDirector.js'
import { voiceKey, spokenText } from '../dialogVoice.js'
import { roundedPath } from '../../canvas/canvasLinePath.js'

export const SIZE = { askW: 300, intW: 290, gapX: 60, gapY: 14, pad: 16, head: 34, colGap: 190, rowGap: 50, startW: 240, endW: 170, endH: 50, lane: 11 }
const TEXT = { en: [30, 19], ru: [36, 16], small: [42, 15] } // [знаков в строке, высота строки] для ширины ноды: с запасом, чтобы текст не упёрся в край

/** Сколько строк займёт текст при переносе по словам, если в строку помещается perLine знаков */
export function linesFor(text, perLine) {
  let lines = 0, left = 0
  for (const w of String(text ?? '').split(/\s+/).filter(Boolean)) {
    if (!lines || w.length > left) { lines += Math.ceil(w.length / perLine); left = perLine - (w.length % perLine || perLine) } else left -= w.length
    left -= 1
  }
  return lines
}
const hText = (text, kind, w = SIZE.askW) => { const [per, lh] = TEXT[kind]; return linesFor(text, Math.round(per * w / SIZE.askW)) * lh }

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

const RETRY_TEXT = '↩ ход не двигается: Мия ждёт другой ответ'
const eventLine = e => `${e.name} → ${e.text}`

/** Высота ноды вопроса: шапка, вопрос, перевод, картинки, блок событий — всё целиком */
function askHeight(turn, events) {
  const ask = linesOf(turn.ask)[0] ?? { text: '— вопроса нет —', ru: '' }
  return 34 + hText(ask.text, 'en') + 4 + hText(ask.ru, 'ru') + ((turn.visual?.items ?? []).length ? 30 : 0) + 34 + events.reduce((n, e) => n + hText(eventLine(e), 'small') + 5, 0) + 14
}
/** Высота ноды ответа: шапка, ответ, реплика Мии с переводом, строка «куда дальше» */
function intentHeight(it, answer, foot) {
  const react = linesOf(it.react)[0] ?? { text: '—', ru: '' }
  return 34 + hText(answer, 'en', SIZE.intW) + 6 + hText(`Мия: ${react.text}`, 'ru', SIZE.intW) + hText(react.ru, 'ru', SIZE.intW) + ((it.fillers ?? []).length ? hText(`** = ${it.fillers.join(' / ')}`, 'small', SIZE.intW) + 4 : 0) + 22 + hText(foot, 'ru', SIZE.intW)
}

/**
 * @param dialog JSON pit-dialog; visit 1|2; voice — карта озвучки
 * @returns {{ nodes, zones, edges, links, bounds }} nodes: { key, kind: 'start'|'ask'|'intent'|'end', seq, turnId, intentId, x, y, w, h, tone, ... }; zones — рамки ходов с номером;
 *   edges — связи «ответ → следующий ход», links — короткие связи «вопрос → его ответы»; bounds — { x0, y0, x1, y1 } всей сцены вместе с коридорами связей
 */
export function buildFinalGraph(dialog, visit = 1, voice = {}) {
  const part = visitPart(dialog, visit)
  const order = orderTurns(part)
  const nodes = []
  const zones = []
  const outs = []
  const links = []
  const askOf = new Map()
  const numOf = new Map(order.map(o => [o.turn.id, o.num]))
  const toText = to => to.map(t => (t === 'end' ? 'конец сцены' : `#${numOf.get(t) ?? '?'} ${t}`)).join(', ')
  const zoneW = SIZE.pad * 2 + SIZE.askW + SIZE.gapX + SIZE.intW
  const colX = c => SIZE.startW + SIZE.colGap + c * (zoneW + SIZE.colGap)
  const colY = new Map()
  for (const { turn, lost, level, num } of order) {
    const intents = turn.intents ?? []
    const events = turnEvents(turn)
    const x = colX(level)
    const y = colY.get(level) ?? 0
    const top = y + SIZE.head
    const ask = { key: `ask:${turn.id}`, kind: 'ask', seq: `${num}`, turnId: turn.id, level, x: x + SIZE.pad, y: top, w: SIZE.askW, h: askHeight(turn, events), turn, events, lost, start: turn.id === part.start, unvoiced: unvoiced(turn, FIELDS_TURN, voice) }
    askOf.set(turn.id, ask)
    nodes.push(ask)
    let iy = top
    intents.forEach((it, i) => {
      const answer = it.ideal ?? (plainAnswer(asList(it.say)[0]) || String(asList(it.say)[0] ?? ''))
      const to = it.retry ? [] : targetsOf(it.next ?? turn.next)
      const n = { key: `int:${turn.id}:${it.id}`, kind: 'intent', seq: `${num}.${i + 1}`, turnId: turn.id, intentId: it.id, level, x: ask.x + SIZE.askW + SIZE.gapX, y: iy, w: SIZE.intW, h: intentHeight(it, answer, it.retry ? RETRY_TEXT : `→ ${toText(to)}`), intent: it, answer, tone: toneOf(it), to, toText: it.retry ? RETRY_TEXT : `→ ${toText(to)}`, unvoiced: unvoiced(it, FIELDS_INTENT, voice) }
      nodes.push(n)
      const mx = ask.x + SIZE.askW + SIZE.gapX / 2
      links.push({ key: n.key, tone: n.tone, retry: !!it.retry, d: roundedPath([{ x: ask.x + SIZE.askW, y: ask.y + 22 }, { x: mx, y: ask.y + 22 }, { x: mx, y: n.y + 22 }, { x: n.x, y: n.y + 22 }]) })
      for (const t of to) outs.push({ from: n, to: t })
      iy += n.h + SIZE.gapY
    })
    const h = SIZE.head + Math.max(ask.h, iy - SIZE.gapY - top) + SIZE.pad
    zones.push({ key: `zone:${turn.id}`, turnId: turn.id, num, label: turn.label ?? '', role: turn.role ?? '', lost, x, y, w: zoneW, h })
    colY.set(level, y + h + SIZE.rowGap)
  }
  const cols = order.length ? Math.max(...order.map(o => o.level)) + 1 : 0
  const bottom = Math.max(0, ...zones.map(z => z.y + z.h))
  const startNode = { key: 'start', kind: 'start', x: 0, y: SIZE.head, w: SIZE.startW, h: 56 + hText(part.brief, 'ru', SIZE.startW), brief: part.brief, level: -1 }
  const end = { key: 'end', kind: 'end', x: colX(cols), y: SIZE.head, w: SIZE.endW, h: SIZE.endH, level: cols }
  nodes.push(startNode, end)
  // Связи: соседняя колонка — через коридор между колонками; дальше (или назад) — вверх в коридор над сценой и вниз перед нужной колонкой. У каждой связи своя дорожка.
  const lanes = new Map()
  const lane = c => { const n = lanes.get(c) ?? 0; lanes.set(c, n + 1); return colX(c) + zoneW + 26 + (n % 12) * SIZE.lane }
  let over = 0
  const route = (from, target, fromLevel) => {
    const x1 = from.x + from.w, y1 = from.y + Math.min(from.h / 2, 60), x2 = target.x, y2 = target.y + 22
    const before = target.level - 1
    if (before === fromLevel) { const lx = fromLevel < 0 ? x1 + 60 : lane(fromLevel); return { x1, y1, x2, y2, pts: [{ x: x1, y: y1 }, { x: lx, y: y1 }, { x: lx, y: y2 }, { x: x2, y: y2 }] } }
    const top = -(26 + over++ * SIZE.lane)
    const lx1 = lane(fromLevel), lx2 = before < 0 ? x2 - 40 : lane(before)
    return { x1, y1, x2, y2, pts: [{ x: x1, y: y1 }, { x: lx1, y: y1 }, { x: lx1, y: top }, { x: lx2, y: top }, { x: lx2, y: y2 }, { x: x2, y: y2 }] }
  }
  const edges = outs.map(o => {
    const target = o.to === 'end' ? end : askOf.get(o.to)
    if (!target) return { from: o.from.key, to: o.to, tone: o.from.tone, missing: true, d: '' } // ход, которого нет: связи нет, нода показывает ошибку
    const r = route(o.from, target, o.from.level)
    return { from: o.from.key, to: o.to, tone: o.from.tone, x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, pts: r.pts, d: roundedPath(r.pts) }
  })
  const first = askOf.get(part.start)
  if (first) { const r = route(startNode, first, -1); edges.unshift({ from: 'start', to: part.start, tone: 'grey', x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, pts: r.pts, d: roundedPath(r.pts) }) }
  return { nodes, zones, edges, links, bounds: { x0: 0, y0: -(26 + over * SIZE.lane), x1: end.x + end.w, y1: Math.max(bottom, end.y + end.h, startNode.y + startNode.h) } }
}
