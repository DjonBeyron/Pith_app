// Правка финала-диалога с холста (вкладка «Финал» канваса): каждая функция принимает JSON pit-dialog и возвращает НОВЫЙ диалог, исходный не трогает.
// visit 1 — первый сценарий (dialog.turns / dialog.start), 2 — второй, для повторного визита (dialog.revisit). Чистые функции, без React.
import { asList } from '../engine/dialogLines.js'

const clone = x => JSON.parse(JSON.stringify(x))
const isEmpty = v => v == null || v === '' || v === false || (Array.isArray(v) && !v.length)

/** Наложить правку на объект: пустое значение ('' / [] / false / null) убирает поле, чтобы JSON не обрастал мусором */
export function applyPatch(obj, patch) {
  for (const [k, v] of Object.entries(patch)) { if (isEmpty(v)) delete obj[k]; else obj[k] = v }
  return obj
}

function withPart(dialog, visit, fn) {
  const d = clone(dialog)
  if (visit === 2) {
    d.revisit ??= { brief: { ru: '' }, start: null, turns: [] }
    const part = { start: d.revisit.start ?? d.revisit.turns[0]?.id ?? null, turns: d.revisit.turns }
    fn(part)
    d.revisit.start = part.start
    d.revisit.turns = part.turns
  } else {
    const part = { start: d.start, turns: d.turns ?? [] }
    fn(part)
    d.start = part.start
    d.turns = part.turns
  }
  return d
}

/** Заменить ссылку на ход во всех next (строка, список правил со счётчиком) */
function mapNext(rule, fn) {
  if (rule == null) return rule
  if (Array.isArray(rule)) return rule.map(r => (typeof r === 'object' && r ? { ...r, goto: Array.isArray(r.goto) ? mapNext(r.goto, fn) : fn(r.goto) } : fn(r))) // goto — id или вложенный список правил
  return fn(rule)
}
function relink(part, from, to) {
  const fn = id => (id === from ? to : id)
  if (part.start === from) part.start = to === 'end' ? part.turns.find(t => t.id !== from)?.id ?? null : to
  for (const t of part.turns) {
    if (t.next != null) t.next = mapNext(t.next, fn)
    for (const it of t.intents ?? []) if (it.next != null) it.next = mapNext(it.next, fn)
  }
}

const freeId = (taken, base) => { let n = 1; while (taken.includes(`${base}${n}`)) n++; return `${base}${n}` }

export const patchTurn = (dialog, visit, turnId, patch) => withPart(dialog, visit, p => { const t = p.turns.find(x => x.id === turnId); if (t) applyPatch(t, patch) })

export const patchIntent = (dialog, visit, turnId, intentId, patch) => withPart(dialog, visit, p => {
  const it = p.turns.find(x => x.id === turnId)?.intents?.find(x => x.id === intentId)
  if (it) applyPatch(it, patch)
})

/** Новый ход после afterId: встаёт в цепочку (берёт next прежнего хода, прежний ведёт в новый). Возвращает { dialog, id } */
export function addTurn(dialog, visit, afterId) {
  let id = null
  const d = withPart(dialog, visit, p => {
    id = freeId(p.turns.map(t => t.id), 'turn')
    const at = p.turns.findIndex(t => t.id === afterId)
    const prev = p.turns[at]
    const turn = { id, label: 'про …', role: 'choice', ask: [{ text: 'New question?', ru: 'Новый вопрос?' }], intents: [{ id: 'answer1', say: 'yes', react: [{ text: 'Okay.', ru: 'Хорошо.' }] }], next: prev?.next ?? 'end' }
    if (prev) prev.next = id
    p.turns.splice(at < 0 ? p.turns.length : at + 1, 0, turn)
    p.start ??= id
  })
  return { dialog: d, id }
}

/** Убрать ход: все стрелки, что вели в него, переводятся туда, куда вёл он сам (или в конец) */
export const removeTurn = (dialog, visit, turnId) => withPart(dialog, visit, p => {
  const t = p.turns.find(x => x.id === turnId)
  if (!t || p.turns.length < 2) return
  const to = asList(t.next).map(r => (typeof r === 'object' && r ? r.goto : r)).find(g => g && g !== turnId) ?? 'end'
  p.turns = p.turns.filter(x => x.id !== turnId)
  relink(p, turnId, to)
})

/** Переименовать ход: id меняется во всех стрелках и в старте. Занятое или пустое имя — без изменений */
export const renameTurn = (dialog, visit, turnId, nextId) => withPart(dialog, visit, p => {
  const id = String(nextId ?? '').trim()
  if (!id || id === 'end' || p.turns.some(t => t.id === id)) return
  const t = p.turns.find(x => x.id === turnId)
  if (!t) return
  t.id = id
  relink(p, turnId, id)
})

export const setStart = (dialog, visit, turnId) => withPart(dialog, visit, p => { if (p.turns.some(t => t.id === turnId)) p.start = turnId })

/** Новый ожидаемый ответ в ходе. Возвращает { dialog, id } */
export function addIntent(dialog, visit, turnId) {
  let id = null
  const d = withPart(dialog, visit, p => {
    const t = p.turns.find(x => x.id === turnId)
    if (!t) return
    t.intents ??= []
    id = freeId(t.intents.map(i => i.id), 'answer')
    t.intents.push({ id, say: 'yes', react: [{ text: 'Okay.', ru: 'Хорошо.' }] })
  })
  return { dialog: d, id }
}

export const removeIntent = (dialog, visit, turnId, intentId) => withPart(dialog, visit, p => {
  const t = p.turns.find(x => x.id === turnId)
  if (t && (t.intents ?? []).length > 1) t.intents = t.intents.filter(i => i.id !== intentId)
})

export const renameIntent = (dialog, visit, turnId, intentId, nextId) => withPart(dialog, visit, p => {
  const t = p.turns.find(x => x.id === turnId)
  const id = String(nextId ?? '').trim()
  if (!t || !id || t.intents.some(i => i.id === id)) return
  t.intents.find(i => i.id === intentId).id = id
  if (t.pickIntent === intentId) t.pickIntent = id
})

/** Завести второй сценарий (повторный визит): заготовка из двух ходов — целевая фраза и прощание. Уже есть — без изменений */
export function addRevisit(dialog) {
  if (dialog?.revisit?.turns?.length) return dialog
  const d = clone(dialog)
  const phrase = d.target?.phrase ?? ''
  d.revisit = {
    brief: { ru: 'Сегодня …' },
    start: 'again',
    turns: [
      { id: 'again', label: 'про твою фразу', role: 'target', ask: [{ text: 'You again. Why?', ru: 'Снова вы. Почему?' }],
        intents: [{ id: 'target', say: phrase.toLowerCase().replace(/[.!?]+$/, ''), ideal: phrase, target: true, react: [{ text: 'I see.', ru: 'Понятно.' }] }], next: 'bye' },
      { id: 'bye', label: 'про прощание', role: 'close', ask: [{ text: 'See you soon.', ru: 'До скорой встречи.' }], intents: [{ id: 'thanks', say: '(thanks|thank you)', react: [{ text: 'Bye.', ru: 'Пока.' }] }], next: 'end' },
    ],
  }
  return d
}

export function removeRevisit(dialog) { const d = clone(dialog); delete d.revisit; return d }

/** Шапка диалога: название, целевая фраза с переводом, брифинг визита */
export function patchMeta(dialog, visit, { title, phrase, ru, brief }) {
  const d = clone(dialog)
  if (title != null) d.title = title
  if (phrase != null) d.target = { ...(d.target ?? {}), phrase }
  if (ru != null) d.target = { ...(d.target ?? {}), ru }
  if (brief != null) {
    if (visit === 2) d.revisit = { ...(d.revisit ?? { turns: [] }), brief: { ru: brief } }
    else d.scene = { ...(d.scene ?? {}), brief: { ...(d.scene?.brief ?? {}), ru: brief } }
  }
  return d
}
