// Настоящие ноды холста (вкладка «Финал») → финал-диалог. Обратная сторона finalNodes.js: всё, что автор сделал на холсте, — правка текста в ноде, протянутая связь, новая или удалённая нода —
// становится JSON pit-dialog, который играет ученик. Роль ноды определяют СВЯЗИ, а не её имя: сообщения чата — цепочка, которая приходит в «Кнопку»; ответы хода — выходы «ученик ответил»
// ноды «Мия спрашивает»; реплика Мии на событие — нода, в которую ведёт выход события. Не подключённая нода в диалог не попадает. Положение нод сохраняется в dialog.canvas. Чистые функции.
// БЕЗ ПОТЕРЬ: поле, которое автор не менял, остаётся как в JSON (пустой react: [], audio реплики, tone сообщения, вложенные правила goto) — правка сравнивается с тем, что дала бы нода из прежних данных.
// Сообщения, которые плеер ставит сам (ноды dlg_auto: задание, билет, вопрос о репетиции), в dialog.intro не пишутся — иначе при игре они встали бы дважды.
import { applyPatch } from './finalEdit.js'
import { isGoalTurn } from '../engine/dialogDirector.js'
import { isParts } from '../engine/dialogParts.js'
import { linesOf } from '../engine/dialogLines.js'
import { introRaw } from './finalChatEdit.js'
import { dataOf, isChatNode, cleanLines, EVENT_FIELD, RULES_NOTE, askData, sayData } from './finalNodeModel.js'

const clone = x => JSON.parse(JSON.stringify(x))
const safeId = s => String(s ?? '').replace(/[^a-z0-9_-]/gi, '')
const unique = (want, used, stem) => { let id = safeId(want) || `${stem}${used.size + 1}`; for (let i = 2; used.has(id); i++) id = `${safeId(want) || stem}${i}`; used.add(id); return id }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const list = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean)
const norm = v => cleanLines(linesOf(v)) // реплики из JSON в том виде, в каком их отдаёт нода
/** Наложить правку, не трогая поля, которые автор не менял: was — та же правка, посчитанная из прежних данных (нет прежних — обычный applyPatch) */
const patchKeep = (obj, patch, was) => applyPatch(obj, was ? Object.fromEntries(Object.entries(patch).filter(([k, v]) => !same(v, was[k]))) : patch)

/** Поля ответа из данных ноды «Ответ ученика» */
const sayPatch = sd => {
  const pats = String(sd.say ?? '').split('\n').map(x => x.trim()).filter(Boolean)
  return { say: pats.length > 1 ? pats : pats[0] ?? '', ideal: String(sd.ideal ?? '').trim(), ru: String(sd.ru ?? '').trim(), fillers: list(sd.fillers), target: !!sd.target, transfer: !!sd.transfer, retry: !!sd.retry, react: cleanLines(sd.react), recast: cleanLines(sd.recast) }
}
/** Поля хода из данных ноды «Мия спрашивает» */
const askPatch = ad => ({ label: String(ad.label ?? '').trim(), role: ad.role ?? '', ask: cleanLines(ad.ask), visual: ad.visualKind || list(ad.visualItems).length ? { kind: ad.visualKind || 'menu', items: list(ad.visualItems) } : null })

/** Сообщение чата из ноды урока: текст → text, голосовое → voice, видеосообщение → circle, системное «схема» → rules. Поля сообщения, которых нет в ноде (tone, bare), берутся из прежнего (raw) */
export function chatMessage(n) {
  const d = dataOf(n)
  const keep = kind => (d.raw?.kind === kind ? d.raw : {})
  if (n.type === 'audio') return { ...keep('voice'), kind: 'voice', text: d.text ?? '' }
  if (n.type === 'circle') return { ...keep('circle'), kind: 'circle', lines: (d.lines ?? []).map(x => String(x).trim()).filter(Boolean) }
  if (n.type === 'system') return d.rules || d.content === RULES_NOTE ? { kind: 'rules' } : { kind: 'text', text: d.content ?? '', tone: 'system' }
  return { ...keep('text'), kind: 'text', text: d.content ?? '' }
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
    for (const n of nodes) if (n.type === 'dlg_auto' && dataOf(n).slot) place(`auto:${dataOf(n).slot}`, n) // сообщения плеера (авто): только положение, своими они не становятся
    const intro = chain.map(chatMessage)
    const bare = { ...base, intro: undefined, revisit: base.revisit ? { ...base.revisit, intro: undefined } : base.revisit }
    const has = visit === 2 ? (base.revisit?.intro ?? []).length > 0 : (base.intro ?? []).length > 0
    if (!(has && same(intro, introRaw(base, visit)))) { // своё вступление без правок остаётся как в JSON
      const own = intro.length && !same(intro, introRaw(bare, visit)) ? intro : null
      if (visit === 2) { d.revisit ??= { brief: { ru: '' }, turns: [] }; if (own) d.revisit.intro = own; else delete d.revisit.intro } else if (own) d.intro = own; else delete d.intro
    }
    const g = dataOf(go)
    d.scene = applyPatch({ ...(d.scene ?? {}) }, { go: String(g.label ?? '').trim() })
  }

  // ходы
  const was = (visit === 2 ? base.revisit?.turns : base.turns) ?? []
  const place0 = n => { const i = was.findIndex(t => t.id === dataOf(n).raw?.id); return i < 0 ? 1e6 + (n.seq ?? 0) : i } // прежние ходы — в прежнем порядке (JSON не «прыгает»), новые — следом
  const asks = nodes.filter(n => n.type === 'dlg_ask').sort((a, b) => place0(a) - place0(b))
  const used = new Set()
  const turnId = new Map(asks.map(n => [n.id, unique(dataOf(n).id, used, 'turn')]))
  const target = n => (n?.type === 'dlg_ask' ? turnId.get(n.id) : 'end')
  const eventLines = (n, key) => { if (n?.type !== 'dlg_mia') return null; place(key, n); const dd = dataOf(n); return dd.auto ? null : cleanLines(dd.lines) }
  // Правило со счётчиком: связи возвращаются в свои ветки по пути (rule: «0», «0.1» — вложенный список goto); ветку без связи считаем концом сцены
  const fillRule = (rule, nexts, path = []) => rule.map((r, i) => {
    const p = [...path, i], obj = typeof r === 'object' && r, g = obj ? r.goto : r
    if (Array.isArray(g)) return { ...r, goto: fillRule(g, nexts, p) }
    const to = target(byId.get(nexts.find(t => String(t.rule) === p.join('.'))?.then))
    return to === 'end' && g == null ? r : obj ? { ...r, goto: to } : to
  })
  const turns = asks.map(a => {
    const ad = dataOf(a), id = turnId.get(a.id), rawTurn = ad.raw ?? null
    place(`ask:${id}`, a)
    const says = [...new Set((a.triggers ?? []).filter(t => t.if === 'dlg_answer').map(t => byId.get(t.then)).filter(n => n?.type === 'dlg_say'))]
    const usedI = new Set()
    const sayId = new Map(says.map(n => [n.id, unique(dataOf(n).id, usedI, 'answer')]))
    const intents = says.map(s => {
      const sd = dataOf(s), iid = sayId.get(s.id), raw = sd.raw ?? null
      place(`say:${id}:${iid}`, s)
      const nexts = (s.triggers ?? []).filter(t => t.if === 'dlg_next')
      const next = sd.retry || !nexts.length ? undefined : Array.isArray(sd.rule) && nexts.some(t => t.rule != null) ? fillRule(sd.rule, nexts) : target(byId.get(nexts[0].then))
      const near = Object.fromEntries([['dlg_near1', 'nearPrompt'], ['dlg_near2', 'nearRecast']].filter(([k]) => thenOf(s, k)).map(([k, f]) => [f, eventLines(thenOf(s, k), `mia:${id}:${f}`) ?? []])) // выход не подключён — поле остаётся как в JSON
      const it = patchKeep({ ...(raw ?? {}), id: iid }, { ...sayPatch(sd), ...near }, raw && { ...sayPatch(sayData(raw)), nearPrompt: norm(raw.nearPrompt), nearRecast: norm(raw.nearRecast) })
      delete it.next
      return { it, next, was: raw?.next }
    })
    const first = intents.find(x => x.next !== undefined)?.next
    const main = rawTurn && rawTurn.next == null ? 'end' : rawTurn && intents.some(x => same(x.next, rawTurn.next)) ? rawTurn.next : first // прежний «дальше» хода остаётся, пока хоть один ответ ведёт туда же; не было — ход вёл в конец
    for (const x of intents) if (x.next !== undefined && (!same(x.next, main) || same(x.next, x.was))) x.it.next = x.next
    const turn = { ...(rawTurn ?? {}), id, intents: intents.map(x => x.it) }
    const goal = isGoalTurn(turn) && !isParts(d)
    const miss2 = thenOf(a, 'dlg_miss2')
    const pickTo = miss2?.type === 'dlg_mia' ? thenOf(miss2, 'dlg_pickto') : null
    const pickId = sayId.get(pickTo?.id) ?? null, moving = turn.intents.filter(i => !i.retry), autoPick = (moving.find(i => i.target) ?? moving[0])?.id // без pickIntent Мия и так выберет этот ответ
    const m2 = eventLines(miss2, `mia:${id}:${goal ? 'choices' : 'pick'}`) ?? []
    const events = Object.fromEntries(['dlg_silent', 'dlg_miss1', 'dlg_miss3'].map(k => [EVENT_FIELD[k], eventLines(thenOf(a, k), `mia:${id}:${EVENT_FIELD[k]}`) ?? []]))
    const next = main ?? rawTurn?.next ?? 'end'
    patchKeep(turn, {
      ...askPatch(ad), next: next === 'end' && rawTurn && rawTurn.next == null ? null : next, ...events,
      pick: goal ? [] : m2, ...(turn.must && !miss2 ? {} : { pickIntent: !goal && pickId && (pickId === rawTurn?.pickIntent || pickId !== autoPick) ? pickId : '' }), // у обязательного хода Мия сама не выбирает: pickIntent остаётся как в JSON
      ...(goal ? { choices: m2 } : {}), // hints / hintKinds / choices хода без цели в редакторе не показываются и остаются как в данных
    }, rawTurn && {
      ...askPatch(askData(rawTurn)), next: rawTurn.next ?? null, ...Object.fromEntries(Object.keys(events).map(f => [f, norm(rawTurn[f])])),
      pick: goal ? [] : norm(rawTurn.pick), pickIntent: rawTurn.pickIntent ?? '', ...(goal ? { choices: norm(rawTurn.choices) } : {}),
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
