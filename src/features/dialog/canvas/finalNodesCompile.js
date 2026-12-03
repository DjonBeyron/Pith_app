// Настоящие ноды холста (вкладка «Финал») → финал-диалог. Обратная сторона finalNodes.js: всё, что автор сделал на холсте, — правка текста в ноде, протянутая связь, новая или удалённая нода —
// становится JSON pit-dialog, который играет ученик. Роль ноды определяют СВЯЗИ, а не её имя: сообщения чата — цепочка, которая приходит в «Кнопку»; ответы хода — выходы «ученик ответил»
// ноды «Мия спрашивает»; реплика Мии на событие — нода, в которую ведёт выход события. Не подключённая нода в диалог не попадает. Положение нод сохраняется в dialog.canvas. Чистые функции.
import { applyPatch } from './finalEdit.js'
import { isGoalTurn } from '../engine/dialogDirector.js'
import { turnTarget } from '../engine/dialogHints.js'
import { introList } from './finalChatEdit.js'
import { dataOf, isChatNode, cleanLines, helpText, EVENT_FIELD, RULES_NOTE } from './finalNodeModel.js'

const clone = x => JSON.parse(JSON.stringify(x))
const safeId = s => String(s ?? '').replace(/[^a-z0-9_-]/gi, '')
const unique = (want, used, stem) => { let id = safeId(want) || `${stem}${used.size + 1}`; for (let i = 2; used.has(id); i++) id = `${safeId(want) || stem}${i}`; used.add(id); return id }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const list = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean)

/** Сообщение чата из ноды урока: текст → text, голосовое → voice, видеосообщение → circle, системное «схема» → rules */
export function chatMessage(n) {
  const d = dataOf(n)
  if (n.type === 'audio') return { kind: 'voice', text: d.text ?? '' }
  if (n.type === 'circle') return { kind: 'circle', lines: (d.lines ?? []).map(x => String(x).trim()).filter(Boolean) }
  if (n.type === 'system') return d.rules || d.content === RULES_NOTE ? { kind: 'rules' } : { kind: 'text', text: d.content ?? '', tone: 'system' }
  return { kind: 'text', text: d.content ?? '' }
}

/** Цепочка сообщений чата, которая приходит в ноду «Кнопка: в сцену» (от первого сообщения к последнему) */
export function chatChain(nodes, go) {
  const chain = []
  let cur = go
  while (cur) {
    const prev = nodes.find(n => isChatNode(n) && !chain.includes(n) && (n.triggers ?? []).some(t => t.then === cur.id))
    if (!prev) break
    chain.unshift(prev)
    cur = prev
  }
  return chain
}

/**
 * @param base диалог до правки (из него берётся всё, чего нет на холсте: цель, сцена, второй визит, озвучка); visit 1|2; nodes, zones — состояние CanvasBoard
 * @returns новый диалог
 */
export function nodesToDialog(base, visit, nodes, zones = null) {
  const d = clone(base)
  const byId = new Map(nodes.map(n => [n.id, n]))
  const pos = {}
  const place = (key, n) => { pos[key] = [Math.round(n.x), Math.round(n.y), n.size] }
  const thenOf = (n, kind) => byId.get((n.triggers ?? []).find(t => t.if === kind)?.then) ?? null

  // чат до сцены и кнопка
  const go = nodes.find(n => n.type === 'dlg_go') ?? null
  if (go) {
    const chain = chatChain(nodes, go)
    chain.forEach((n, i) => place(`chat:${i}`, n))
    place('go', go)
    const intro = chain.map(chatMessage)
    const std = introList({ ...base, intro: undefined, revisit: base.revisit ? { ...base.revisit, intro: undefined } : base.revisit }, visit)
    const own = intro.length && !same(intro, std) ? intro : null
    if (visit === 2) { d.revisit ??= { brief: { ru: '' }, turns: [] }; if (own) d.revisit.intro = own; else delete d.revisit.intro } else if (own) d.intro = own; else delete d.intro
    const g = dataOf(go)
    d.scene = applyPatch({ ...(d.scene ?? {}) }, { go: String(g.label ?? '').trim() })
    d.pit = applyPatch({ ...(d.pit ?? {}) }, { hello: String(g.hello ?? '').trim() })
    if (!Object.keys(d.pit).length) delete d.pit
  }

  // ходы
  const was = (visit === 2 ? base.revisit?.turns : base.turns) ?? []
  const place0 = n => { const i = was.findIndex(t => t.id === dataOf(n).raw?.id); return i < 0 ? 1e6 + (n.seq ?? 0) : i } // прежние ходы — в прежнем порядке (JSON не «прыгает»), новые — следом
  const asks = nodes.filter(n => n.type === 'dlg_ask').sort((a, b) => place0(a) - place0(b))
  const used = new Set()
  const turnId = new Map(asks.map(n => [n.id, unique(dataOf(n).id, used, 'turn')]))
  const target = n => (n?.type === 'dlg_ask' ? turnId.get(n.id) : 'end')
  const eventLines = (n, key) => { if (n?.type !== 'dlg_mia') return null; place(key, n); const dd = dataOf(n); return dd.auto ? null : cleanLines(dd.lines) }
  const turns = asks.map(a => {
    const ad = dataOf(a), id = turnId.get(a.id)
    place(`ask:${id}`, a)
    const says = [...new Set((a.triggers ?? []).filter(t => t.if === 'dlg_answer').map(t => byId.get(t.then)).filter(n => n?.type === 'dlg_say'))]
    const usedI = new Set()
    const sayId = new Map(says.map(n => [n.id, unique(dataOf(n).id, usedI, 'answer')]))
    const intents = says.map(s => {
      const sd = dataOf(s), iid = sayId.get(s.id)
      place(`say:${id}:${iid}`, s)
      const pats = String(sd.say ?? '').split('\n').map(x => x.trim()).filter(Boolean)
      const nexts = (s.triggers ?? []).filter(t => t.if === 'dlg_next')
      const next = sd.retry || !nexts.length ? undefined : nexts.length > 1 && Array.isArray(sd.rule) ? sd.rule.map((r, i) => { const g = target(byId.get(nexts.find(t => t.rule === i)?.then)); return typeof r === 'object' && r ? { ...r, goto: g } : g }) : target(byId.get(nexts[0].then))
      const it = applyPatch({ ...(sd.raw ?? {}), id: iid }, { say: pats.length > 1 ? pats : pats[0] ?? '', ideal: String(sd.ideal ?? '').trim(), fillers: list(sd.fillers), target: !!sd.target, transfer: !!sd.transfer, retry: !!sd.retry, react: cleanLines(sd.react), recast: cleanLines(sd.recast),
        nearPrompt: eventLines(thenOf(s, 'dlg_near1'), `mia:${id}:nearPrompt`) ?? [], nearRecast: eventLines(thenOf(s, 'dlg_near2'), `mia:${id}:nearRecast`) ?? [] })
      delete it.next
      return { it, next }
    })
    const main = intents.find(x => x.next !== undefined)?.next
    for (const x of intents) if (x.next !== undefined && !same(x.next, main)) x.it.next = x.next
    const turn = { ...(ad.raw ?? {}), id, intents: intents.map(x => x.it) }
    const goal = isGoalTurn(turn)
    const miss2 = thenOf(a, 'dlg_miss2'), pitN = [thenOf(a, 'dlg_help'), thenOf(a, 'dlg_miss3')].find(n => n?.type === 'dlg_pit') ?? null
    const pd = pitN ? dataOf(pitN) : {}
    if (pitN) place(`pit:${id}`, pitN)
    const pickTo = miss2?.type === 'dlg_mia' ? thenOf(miss2, 'dlg_pickto') : null
    // помощь Пита обычными нодами чата: цепочка от выхода «зовёт Пита», до трёх ступеней; тип ноды — как Пит отвечает (голосовое / текст)
    const chain = []
    for (let n = thenOf(a, 'dlg_help'); isChatNode(n) && chain.length < 3 && !chain.includes(n); n = byId.get(n.triggers?.[0]?.then)) chain.push(n)
    chain.forEach((n, i) => place(`help:${id}:${i + 1}`, n))
    const hints = chain.length ? [0, 1, 2].map(i => { const t = chain[i] ? helpText(chain[i]) : ''; return t === (chain[i]?.help?.auto ?? null) ? '' : t }) : (pd.hints ?? []).map(h => String(h ?? '').trim())
    const kinds = [0, 1, 2].map(i => (chain[i]?.type === 'text' ? 'text' : 'voice'))
    const pickId = sayId.get(pickTo?.id) ?? null, moving = turn.intents.filter(i => !i.retry), autoPick = (moving.find(i => i.target) ?? moving[0])?.id // без pickIntent Мия и так выберет этот ответ
    const m2 = eventLines(miss2, `mia:${id}:${goal ? 'choices' : 'pick'}`) ?? []
    applyPatch(turn, {
      label: String(ad.label ?? '').trim(), role: ad.role ?? '', ask: cleanLines(ad.ask), next: main ?? ad.raw?.next ?? 'end',
      visual: ad.visualKind || list(ad.visualItems).length ? { kind: ad.visualKind || 'menu', items: list(ad.visualItems) } : null,
      ...Object.fromEntries(['dlg_silent', 'dlg_miss1', 'dlg_miss3'].map(k => [EVENT_FIELD[k], eventLines(thenOf(a, k), `mia:${id}:${EVENT_FIELD[k]}`) ?? []])),
      pick: goal ? [] : m2, pickIntent: !goal && pickId && (pickId === ad.raw?.pickIntent || pickId !== autoPick) ? pickId : '',
      choices: goal ? m2 : turnTarget(turn) || !pitN ? [] : cleanLines(pd.choices),
      hints: hints.some(Boolean) ? hints : [], hintKinds: kinds.includes('text') ? kinds : [],
    })
    return turn
  })
  const start = target(thenOf(go ?? {}, 'dlg_tap'))
  const first = go && start !== 'end' ? start : turns[0]?.id ?? null
  if (visit === 2) { d.revisit ??= { brief: { ru: '' } }; d.revisit.turns = turns; d.revisit.start = first } else { d.turns = turns; d.start = first }

  // разбор после сцены
  const outro = { ...(d.outro ?? {}) }
  for (const n of nodes.filter(x => x.type === 'dlg_outro')) {
    const od = dataOf(n)
    if (od.step) place(`out:${od.step}`, n)
    for (const [k, v] of Object.entries(od.texts ?? {})) { if (String(v ?? '').trim()) outro[k] = v; else delete outro[k] }
  }
  if (Object.keys(outro).length) d.outro = outro; else delete d.outro

  d.canvas = { ...(d.canvas ?? {}), [`v${visit}`]: { pos, ...(zones?.length ? { zones } : {}) } }
  return d
}
