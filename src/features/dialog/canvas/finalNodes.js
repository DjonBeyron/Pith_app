// Финал-диалог → настоящие ноды холста урока (вкладка «Финал»). Тот же формат, что у урока: { id, seq, x, y, size, type, triggers: [{ id, if, then }], typeData }.
//  • чат Пита до сцены — обычные ноды урока: текст, голосовое, видеосообщение, системное (схема правил), связаны триггерами, как в уроке;
//  • «Кнопка: в сцену» → ходы сцены: «Мия спрашивает» с выходами на каждый ответ ученика и на каждое событие (молчит, не понят 1–3-й раз, зовёт Пита),
//    «Ответ ученика» с выходом «дальше», «Мия: ответ не по сценарию», «Пит в мини-чате»; после сцены — цепочка «Разбор Пита».
// Положение нод: сохранённое (dialog.canvas.v1 / v2 — его пишет finalNodesCompile.js) или авто-раскладка слева направо. Обратно в диалог — finalNodesCompile.js. Чистые функции.
import { asList, linesOf } from '../engine/dialogLines.js'
import { hintChunk, turnTarget } from '../engine/dialogHints.js'
import { makeDefaultTriggers } from '../../canvas/nodeDefaults.js'
import { renumber, NODE_SLOT } from '../../canvas/nodeGraph.js'
import { visitPart, orderTurns, turnEvents, chatBefore, chatAfter, targetsOf } from './finalParts.js'
import { out, RULES_NOTE, nodeSummary } from './finalNodeModel.js'

const lines = list => { const l = linesOf(list).map(x => ({ text: x.text ?? '', ru: x.ru ?? '' })); return l.length ? l : [{ text: '', ru: '' }] }
const EVENT_OUT = { rephrase: 'dlg_silent', reprompt: 'dlg_miss1', pick: 'dlg_miss2', choices: 'dlg_miss2', giveUp: 'dlg_miss3', model: 'dlg_miss3' }
const H = { text: 340, audio: 420, circle: 320, system: 340, go: 340 } // высоты развёрнутых нод чата (замер на доске) для авто-раскладки // оценка высоты ноды для авто-раскладки
const MINI_W = 255, SAY_DX = MINI_W + 70
export const COL_W = SAY_DX + MINI_W + 130
/** Высота свёрнутой ноды сцены: шапка + строки подписи (≈ 36 знаков в строке) */
const miniH = n => 38 + nodeSummary(n).reduce((h, r) => h + Math.max(1, Math.ceil((r.who.length + r.text.length + 2) / 34)) * 16 + 2, 8)

/** Сохранённое положение нод визита: { pos: { ключ: [x, y, size] }, zones } */
export const savedLayout = (dialog, visit) => dialog?.canvas?.[`v${visit}`] ?? null

/**
 * @returns {{ nodes, zones }} ноды и зоны (рамки частей) для CanvasBoard. У каждой ноды key — её роль в диалоге (chat:0, go, ask:order, say:order:pizza, mia:order:rephrase, pit:order, out:back)
 */
export function dialogToNodes(dialog, visit = 1) {
  const part = visitPart(dialog, visit)
  const order = orderTurns(part)
  const saved = savedLayout(dialog, visit)
  const nodes = [], zones = []
  const mk = (key, type, x, y, size, data, triggers) => {
    const p = saved?.pos?.[key]
    const n = { id: key, key, seq: 0, x: p?.[0] ?? x, y: p?.[1] ?? y, size: p?.[2] ?? size, type, triggers, typeData: { [type]: data } }
    nodes.push(n)
    return n
  }
  const zone = (id, label, color, x, y, width, height) => zones.push({ id, label, color, x: x - 26, y: y - 54, width: width + 52, height: height + 80 })
  const askKey = id => (id === 'end' || id == null ? 'out:back' : `ask:${id}`)

  // ── чат Пита до сцены: обычные ноды урока ──
  const before = chatBefore(dialog, visit)
  let y = 0
  before.messages.forEach((m, i) => {
    const next = i + 1 < before.messages.length ? `chat:${i + 1}` : 'go'
    const type = m.kind === 'voice' ? 'audio' : m.kind === 'circle' ? 'circle' : m.kind === 'rules' ? 'system' : 'text'
    const data = type === 'audio' ? { file_id: null, text: m.text ?? '' } : type === 'circle' ? { file_id: null, crop: { x: 0, y: 0, scale: 1 }, lines: m.lines ?? [] }
      : type === 'system' ? { content: RULES_NOTE, rules: true } : { content: m.text ?? '', replyToSeq: null, hardWrap: false }
    mk(`chat:${i}`, type, 0, y, 'max', data, makeDefaultTriggers(type, next))
    y += H[type] + 40
  })
  mk('go', 'dlg_go', 0, y, 'max', { label: dialog?.scene?.go ?? '', labelAuto: before.go, hello: dialog?.pit?.hello ?? '', helloAuto: before.hello }, [out('dlg_tap', part.start ? `ask:${part.start}` : null)])
  zone('zone:before', 'Чат с Питом · до сцены', '#b6fe3b', 0, 0, 308, y + H.go)

  // ── ходы сцены ──
  const X0 = NODE_SLOT + 220
  const colY = new Map()
  const lanes = []
  for (const { turn, level, num } of order) {
    const x = X0 + level * COL_W, top = colY.get(level) ?? 0
    const events = turnEvents(turn, dialog)
    const answers = (turn.intents ?? []).map(it => out('dlg_answer', `say:${turn.id}:${it.id}`))
    const trig = [] // сначала события, потом ответы: номера нод идут по выходам, и события хода получают номера сразу за вопросом
    let ey = top
    const drop = (n, gap = 14) => { n.y = saved?.pos?.[n.key]?.[1] ?? ey; ey += miniH(n) + gap; return n } // свёрнутые ноды встают друг под другом по своей настоящей высоте
    const mia = (key, e, extra = []) => { const n = mk(key, 'dlg_mia', x + 26, ey, 'mini', { lines: e.own ? lines(turn[e.field] ?? (turn.intents ?? []).find(i => i.id === e.intentId)?.[e.field]) : [{ text: e.text, ru: e.ru }], auto: !e.own, what: e.when }, extra); return n }
    let pit = null
    const lane = [] // ветка мини-чата Пита этого хода: встаёт отдельной полосой под сценой
    const autoHints = [1, 2, 3].map(l => hintChunk({ ...turn, hints: null }, l))
    const pitNode = last => (pit ??= (() => {
      if (!turnTarget(turn)) { const n = mk(`pit:${turn.id}`, 'dlg_pit', x, 0, 'mini', { hints: ['', '', ''], hintsAuto: autoHints, noTarget: true, choices: lines(turn.choices) }, []); lane.push(n); return [n, n, n] }
      // три ступени подсказки — обычные ноды чата: голосовое или текст (тип ноды = как Пит ответит), связаны по порядку просьб
      return [0, 1, 2].map(i => {
        const own = turn.hints?.[i] == null ? '' : typeof turn.hints[i] === 'string' ? turn.hints[i] : turn.hints[i].text ?? ''
        const type = turn.hintKinds?.[i] === 'text' ? 'text' : 'audio', text = own || autoHints[i]
        const n = mk(`help:${turn.id}:${i + 1}`, type, x, 0, 'mini', type === 'text' ? { content: text, replyToSeq: null, hardWrap: false } : { file_id: null, text }, makeDefaultTriggers(type, i < 2 ? `help:${turn.id}:${i + 2}` : null))
        n.help = { level: i + 1, auto: autoHints[i] }
        lane.push(n)
        return n
      })
    })())[last ? 2 : 0]
    const near = {}
    for (const e of events) {
      if (EVENT_OUT[e.ev]) {
        const kind = EVENT_OUT[e.ev]
        if (e.ev === 'model') trig.push(out(kind, pitNode(true).id))
        else trig.push(out(kind, mia(`mia:${turn.id}:${e.ev}`, e, e.ev === 'pick' ? [out('dlg_pickto', e.pickId ? `say:${turn.id}:${e.pickId}` : null)] : []).id))
      } else if (e.ev === 'nearPrompt' || e.ev === 'nearRecast') near[e.ev] = { id: mia(`mia:${turn.id}:${e.ev}`, e, []).id, intentId: e.intentId }
    }
    trig.push(out('dlg_help', pitNode().id), ...answers)
    const { intents: _i, ...raw } = turn
    const ask = mk(`ask:${turn.id}`, 'dlg_ask', x, top, 'mini', { id: turn.id, label: turn.label ?? '', role: turn.role ?? '', ask: lines(turn.ask), visualKind: turn.visual?.kind ?? '', visualItems: (turn.visual?.items ?? []).join(', '), raw }, trig)
    drop(ask, 26)
    for (const n of nodes.filter(k => k.key.startsWith(`mia:${turn.id}:`))) drop(n) // события хода — под вопросом, в порядке лестницы
    let sy = top
    for (const it of turn.intents ?? []) {
      const rule = it.next ?? turn.next
      const tr = it.retry ? [] : Array.isArray(rule) ? rule.map((r, idx) => out('dlg_next', askKey(targetsOf([r])[0]), { rule: idx })) : [out('dlg_next', askKey(targetsOf(rule)[0]))]
      if (it.target || it.transfer) tr.push(out('dlg_near1', near.nearPrompt?.intentId === it.id ? near.nearPrompt.id : null), out('dlg_near2', near.nearRecast?.intentId === it.id ? near.nearRecast.id : null))
      const sn = mk(`say:${turn.id}:${it.id}`, 'dlg_say', x + SAY_DX, sy, 'mini', { id: it.id, say: asList(it.say).join('\n'), ideal: it.ideal ?? '', fillers: (it.fillers ?? []).join(', '), target: !!it.target, transfer: !!it.transfer, retry: !!it.retry, react: lines(it.react), recast: linesOf(it.recast).length ? lines(it.recast) : [], raw: it, rule: Array.isArray(rule) ? rule : null }, tr)
      sy += miniH(sn) + 22
    }
    const h = Math.max(ey, sy) - top
    zone(`zone:${turn.id}`, `Ход ${num}${turn.label ? ` · ${turn.label}` : ''}`, '#5fb8ff', x, top, SAY_DX + MINI_W, h)
    colY.set(level, top + h + 130)
    lanes.push({ level, x, num, turn, lane })
  }

  // ── мини-чат Пита: независимая ветка под сценой. Под каждым ходом — его помощь (зона показывает, на каком участке какая) ──
  const laneTop = Math.max(0, ...zones.filter(z => z.id !== 'zone:before').map(z => z.y + z.height)) + 140 // сразу под ходами сцены (длинный чат слева не отодвигает ветку)
  const laneY = new Map()
  for (const { level, x, num, turn, lane } of lanes) {
    const top = laneY.get(level) ?? laneTop
    let ly = top
    for (const n of lane) { const p = saved?.pos?.[n.key]; n.x = p?.[0] ?? x; n.y = p?.[1] ?? ly; ly += miniH(n) + 14 }
    zone(`zone:pit:${turn.id}`, `Мини-чат Пита · помощь в ходе ${num}${turn.label ? ` (${turn.label})` : ''}`, '#35c2c9', x, top, SAY_DX + MINI_W, ly - top)
    laneY.set(level, ly + 120)
  }

  // ── разбор Пита после сцены ──
  const ax = X0 + (order.length ? Math.max(...order.map(o => o.level)) + 1 : 0) * COL_W
  const steps = chatAfter(dialog)
  let ay = 0
  steps.forEach((s, i) => {
    const on = mk(`out:${s.id}`, 'dlg_outro', ax, ay, 'mini', { step: s.id, title: s.title, voice: !!s.voice, variants: s.variants.map(v => ({ key: v.key, when: v.when, auto: v.key ? '' : v.text })), texts: Object.fromEntries(s.variants.filter(v => v.key).map(v => [v.key, dialog?.outro?.[v.key] ?? ''])) },
      [out('dlg_then', steps[i + 1] ? `out:${steps[i + 1].id}` : null)])
    ay += miniH(on) + 22
  })
  zone('zone:after', 'Чат с Питом · после сцены', '#b6fe3b', ax, 0, MINI_W, ay)
  for (const n of nodes) if (n.size === 'mini' && (n.type.startsWith('dlg_') || n.help)) n.boxH = miniH(n)
  return { nodes: renumber(nodes), zones: saved?.zones?.length ? saved.zones : zones }
}

