// Холст финала-диалога (вкладка «Финал» канваса): раскладывает ВЕСЬ финал по доске нодами с готовыми координатами — слева направо, как идёт ученик:
// «Чат с Питом · до кафе» (сообщения по очереди, кнопка перехода, мини-чат Пита) → ходы сцены (рамка = ход: слева «Мия спрашивает» и под ней события хода отдельными нодами —
// что скажет Мия при тишине / непонятном ответе и что ответит Пит в мини-чате, справа ответы ученика) → «Чат с Питом · после кафе» (шаги разбора и их варианты).
// Содержание берётся из finalParts.js (те же функции, что работают у ученика), здесь только раскладка: высота ноды по длине текста, связи по свободным коридорам. Чистые функции.
import { asList, linesOf } from '../engine/dialogLines.js'
import { voiceKey, spokenText } from '../dialogVoice.js'
import { roundedPath } from '../../canvas/canvasLinePath.js'
import { visitPart, targetsOf, orderTurns, plainAnswer, toneOf, turnEvents, chatBefore, chatAfter } from './finalParts.js'

export const SIZE = { w: 300, gapX: 60, gapY: 14, pad: 16, head: 34, colGap: 190, rowGap: 50, lane: 11, inset: 20 }
const ROW = { top: [99, 16], en: [33, 19], ru: [40, 16], small: [46, 15], foot: [38, 16] } // [знаков в строке при ширине 300, высота строки] — с запасом, чтобы текст не упёрся в край
const KIND_RU = { text: 'текст', voice: 'голосовое', circle: 'видео-кружок', rules: 'схема правил' }
const FLAG = { gold: ' · целевая фраза', violet: ' · перенос', yellow: ' · возврат', green: '' }
const LETTERS = 'абвгдежзик'

/** Сколько строк займёт текст при переносе по словам, если в строку помещается perLine знаков */
export function linesFor(text, perLine) {
  let lines = 0, left = 0
  for (const w of String(text ?? '').split(/\s+/).filter(Boolean)) {
    if (!lines || w.length > left) { lines += Math.ceil(w.length / perLine); left = perLine - (w.length % perLine || perLine) } else left -= w.length
    left -= 1
  }
  return lines
}

/** Высота ноды по её строкам (rows: [{ t: 'top'|'en'|'ru'|'small'|'foot', text }]) и ширине */
export function nodeHeight(rows, w = SIZE.w) {
  const body = rows.reduce((n, r) => { const [per, lh] = ROW[r.t]; return n + (r.t === 'top' ? lh : Math.max(1, linesFor(r.text, Math.round(per * w / SIZE.w))) * lh) + 4 }, 0)
  return 24 + body + 6
}

const row = (t, text) => ({ t, text: String(text ?? '') })
const mk = (key, kind, tone, x, y, w, rows, extra = {}) => { const filled = rows.filter(r => r.text); return { key, kind, tone, x, y, w, h: nodeHeight(filled, w), rows: filled, ...extra } }
const first = list => linesOf(list)[0] ?? { text: '', ru: '' }
const unvoiced = (texts, voice) => texts.filter(t => t && !voice[voiceKey(spokenText(t))]?.url).length
const midLeft = n => ({ x: n.x, y: n.y + 22 })
const down = (a, b, tone) => ({ key: `${a.key}>${b.key}`, tone, d: `M ${a.x + 40} ${a.y + a.h} L ${b.x + 40} ${b.y}` })

/**
 * @param dialog JSON pit-dialog; visit 1|2; voice — карта озвучки
 * @returns {{ nodes, zones, edges, links, bounds }} nodes: { key, kind: 'chat'|'go'|'hello'|'ask'|'event'|'intent'|'outro', tone, seq, far, sel, x, y, w, h, rows };
 *   sel — что открыть в правке по нажатию; edges — связи между ходами и частями (со стрелкой), links — короткие связи внутри рамки; bounds — границы всей доски
 */
export function buildFinalGraph(dialog, visit = 1, voice = {}) {
  const part = visitPart(dialog, visit)
  const order = orderTurns(part)
  const numOf = new Map(order.map(o => [o.turn.id, o.num]))
  const nodes = [], zones = [], links = [], outs = []
  const W = SIZE.w
  const zoneW = SIZE.pad * 2 + W * 2 + SIZE.gapX
  const sideW = SIZE.pad * 2 + W
  const colX = c => sideW + SIZE.colGap + c * (zoneW + SIZE.colGap)

  // ── Чат с Питом до кафе ──
  const before = chatBefore(dialog, visit)
  let y = SIZE.head
  let prev = null
  const chain = n => { nodes.push(n); if (prev) links.push(down(prev, n, 'chat')); prev = n; y += n.h + SIZE.gapY + 8 }
  before.messages.forEach((m, i) => chain(mk(`chat:${i}`, 'chat', 'chat', SIZE.pad, y, W,
    [row('top', `Ч${i + 1} · Пит в чате · ${KIND_RU[m.kind] ?? m.kind}`), ...(m.kind === 'circle' ? (m.lines ?? []).map(t => row('ru', t)) : [row(m.kind === 'rules' ? 'small' : 'ru', m.kind === 'rules' ? 'картинка: как устроена сцена (микрофон, Пит, огоньки)' : m.text)])],
    { seq: `Ч${i + 1}`, far: KIND_RU[m.kind], level: -1, sel: { chat: i }, unvoiced: unvoiced(m.kind === 'circle' ? m.lines ?? [] : m.kind === 'voice' ? [m.text] : [], voice) })))
  const go = mk('go', 'go', 'grey', SIZE.pad, y, W, [row('top', 'Кнопка в чате'), row('en', before.go), row('foot', '→ чат сворачивается, открывается кафе')], { seq: '→', far: 'в кафе', level: -1, sel: { go: true } })
  chain(go)
  const hello = mk('hello', 'hello', 'teal', SIZE.pad, y, W, [row('top', 'Кафе · мини-чат Пита открыт'), row('ru', before.hello), row('small', 'мини-чат живёт рядом со сценой всё время: каждая просьба о помощи и ответ Пита остаются в его истории')], { seq: 'Пит', far: 'мини-чат', level: -1, sel: { hello: true }, unvoiced: unvoiced([before.hello], voice) })
  nodes.push(hello)
  links.push({ ...down(go, hello, 'teal'), dashed: true })
  zones.push({ key: 'zone:before', title: 'Чат с Питом · до кафе', x: 0, y: 0, w: sideW, h: hello.y + hello.h + SIZE.pad })

  // ── Ходы сцены ──
  const askOf = new Map()
  const colY = new Map()
  for (const { turn, lost, level, num } of order) {
    const intents = turn.intents ?? []
    const x = colX(level), zy = colY.get(level) ?? 0, top = zy + SIZE.head
    const q = first(turn.ask)
    const pics = (turn.visual?.items ?? []).length ? `на экране: ${turn.visual.items.join(' · ')}` : ''
    const ask = mk(`ask:${turn.id}`, 'ask', 'ask', x + SIZE.pad, top, W, [row('top', `#${num} · Мия спрашивает`), row('en', q.text || '— вопроса нет —'), row('ru', q.ru), row('small', pics)],
      { seq: `#${num}`, far: turn.label || turn.id, turnId: turn.id, level, lost, sel: { turnId: turn.id }, unvoiced: unvoiced([q.text], voice) })
    askOf.set(turn.id, ask)
    nodes.push(ask)
    let iy = top
    const byIntent = new Map()
    intents.forEach((it, i) => {
      const answer = it.ideal ?? (plainAnswer(asList(it.say)[0]) || String(asList(it.say)[0] ?? ''))
      const to = it.retry ? [] : targetsOf(it.next ?? turn.next)
      const toText = it.retry ? '↩ ход не двигается: Мия ждёт другой ответ' : `→ ${to.map(t => (t === 'end' ? 'чат после кафе' : `#${numOf.get(t) ?? '?'} ${t}`)).join(', ')}`
      const r = first(it.react)
      const n = mk(`int:${turn.id}:${it.id}`, 'intent', toneOf(it), ask.x + W + SIZE.gapX, iy, W,
        [row('top', `#${num}.${i + 1} · Ответ ученика${FLAG[toneOf(it)]}`), row('en', answer), row('small', (it.fillers ?? []).length ? `** = ${it.fillers.join(' / ')}` : ''), row('ru', `Мия: ${r.text || '—'}`), row('ru', r.ru), row('foot', toText)],
        { seq: `#${num}.${i + 1}`, far: answer, turnId: turn.id, intentId: it.id, level, to, sel: { turnId: turn.id, intentId: it.id }, unvoiced: unvoiced([r.text], voice) })
      nodes.push(n)
      byIntent.set(it.id, n)
      const mx = ask.x + W + SIZE.gapX / 2 - 8
      links.push({ key: n.key, tone: n.tone, dashed: !!it.retry, d: roundedPath([{ x: ask.x + W, y: ask.y + 22 }, { x: mx, y: ask.y + 22 }, { x: mx, y: n.y + 22 }, midLeft(n)]) })
      for (const t of to) outs.push({ from: n, to: t })
      iy += n.h + SIZE.gapY
    })
    let ey = ask.y + ask.h + SIZE.gapY
    turnEvents(turn, dialog).forEach((e, i) => {
      const pit = e.who === 'pit'
      const n = mk(`ev:${turn.id}:${e.ev}`, 'event', pit ? 'teal' : 'red', ask.x + SIZE.inset, ey, W - SIZE.inset,
        [row('top', `#${num}${LETTERS[i] ?? ''} · ${e.when}`), ...(pit ? [row('ru', `Пит в мини-чате: ${e.ru}`), row('en', e.text)] : [row('en', e.text), row('ru', e.ru)]), row('foot', e.then)],
        { seq: `#${num}${LETTERS[i] ?? ''}`, far: e.when, turnId: turn.id, level, sel: { turnId: turn.id, ...(e.intentId ? { intentId: e.intentId } : {}), field: e.field }, unvoiced: unvoiced(pit ? [e.ru, e.text] : [e.text], voice) })
      nodes.push(n)
      const rail = ask.x + 9
      links.push({ key: n.key, tone: n.tone, dashed: true, d: roundedPath([{ x: rail, y: ask.y + ask.h }, { x: rail, y: n.y + 22 }, midLeft(n)]) })
      const picked = e.pickId && byIntent.get(e.pickId)
      if (picked) { const mx = ask.x + W + SIZE.gapX / 2 + 10; links.push({ key: `${n.key}>pick`, tone: 'red', dashed: true, arrow: midLeft(picked), d: roundedPath([{ x: n.x + n.w, y: n.y + 22 }, { x: mx, y: n.y + 22 }, { x: mx, y: picked.y + 40 }, { x: picked.x, y: picked.y + 40 }]) }) }
      ey += n.h + SIZE.gapY
    })
    const h = SIZE.head + Math.max(ey, iy) - SIZE.gapY - top + SIZE.pad
    zones.push({ key: `zone:${turn.id}`, turnId: turn.id, num, title: `Ход ${num}${turn.label ? ` · ${turn.label}` : ''}`, note: turn.id, lost, x, y: zy, w: zoneW, h })
    colY.set(level, zy + h + SIZE.rowGap)
  }

  // ── Чат с Питом после кафе ──
  const cols = order.length ? Math.max(...order.map(o => o.level)) + 1 : 0
  const ax = colX(cols)
  let ay = SIZE.head, back = null, last = null, widest = 1
  chatAfter(dialog).forEach((step, si) => {
    widest = Math.max(widest, step.variants.length)
    const row1 = step.variants.map((v, vi) => mk(`out:${step.id}:${vi}`, 'outro', 'chat', ax + SIZE.pad + vi * (W + SIZE.gapY), ay, W,
      [row('top', `П${si + 1} · ${step.title}${step.voice ? ' · голосовое' : ''}`), row('small', `если: ${v.when}`), row('ru', v.text)],
      { seq: `П${si + 1}`, far: step.title, level: cols, sel: v.key ? { outro: v.key } : null, unvoiced: step.voice ? unvoiced([v.text], voice) : 0 }))
    nodes.push(...row1)
    if (last) links.push(down(last, row1[0], 'chat'))
    back ??= row1[0]
    last = row1[0]
    ay += Math.max(...row1.map(n => n.h)) + SIZE.gapY + 8
  })
  const afterW = SIZE.pad * 2 + widest * W + (widest - 1) * SIZE.gapY
  zones.push({ key: 'zone:after', title: 'Чат с Питом · после кафе', x: ax, y: 0, w: afterW, h: ay - SIZE.gapY - 8 + SIZE.pad })

  // ── Связи между частями: соседняя колонка — через коридор между колонками; дальше — вверх в коридор над доской и вниз перед нужной колонкой. У каждой связи своя дорожка ──
  const lanes = new Map()
  const lane = c => { const n = lanes.get(c) ?? 0; lanes.set(c, n + 1); return (c < 0 ? sideW : colX(c) + zoneW) + 26 + (n % 12) * SIZE.lane }
  let over = 0
  const route = (from, target) => {
    const p0 = { x: from.x + from.w, y: from.y + Math.min(from.h / 2, 60) }, p1 = midLeft(target)
    if (target.level - 1 === from.level) { const lx = lane(from.level); return [p0, { x: lx, y: p0.y }, { x: lx, y: p1.y }, p1] }
    const top = -(26 + over++ * SIZE.lane), lx1 = lane(from.level), lx2 = lane(target.level - 1)
    return [p0, { x: lx1, y: p0.y }, { x: lx1, y: top }, { x: lx2, y: top }, { x: lx2, y: p1.y }, p1]
  }
  const edge = (from, target, to, tone) => { const pts = route(from, target); return { from: from.key, to, tone, x1: pts[0].x, y1: pts[0].y, x2: pts.at(-1).x, y2: pts.at(-1).y, pts, d: roundedPath(pts) } }
  const edges = []
  const firstAsk = askOf.get(part.start)
  if (firstAsk) edges.push(edge(go, firstAsk, part.start, 'grey'))
  for (const o of outs) {
    const target = o.to === 'end' ? back : askOf.get(o.to)
    edges.push(target ? edge(o.from, target, o.to, o.from.tone) : { from: o.from.key, to: o.to, tone: o.from.tone, missing: true, d: '', pts: [] }) // хода нет: связи нет, проверка покажет ошибку
  }
  return { nodes, zones, edges, links, bounds: { x0: 0, y0: -(26 + over * SIZE.lane), x1: ax + afterW, y1: Math.max(...zones.map(z => z.y + z.h)) } }
}
