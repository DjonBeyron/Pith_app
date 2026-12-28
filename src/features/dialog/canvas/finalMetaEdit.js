// Правка «обвязки» финала-диалога из боковой панели «Сцена» холста (FinalSceneForm.jsx): id, части и слова целевой фразы, шаги просьбы Пита (scene.brief.steps),
// ответы, исполняющие просьбу (dialog.wish), и репетиция (dialog.lesson — пока JSON-ом, с проверкой линтера). Каждая функция возвращает НОВЫЙ диалог. Чистые функции, без React.
import { lintLesson } from '../engine/dialogLintLesson.js'

const clone = x => JSON.parse(JSON.stringify(x))
/** «a, b ,c» → ['a', 'b', 'c'] и обратно — для полей-списков (id ответов, части фразы) */
export const listOf = text => String(text ?? '').split(',').map(x => x.trim()).filter(Boolean)
export const listText = list => (Array.isArray(list) ? list : []).join(', ')

/** id финала: латиница, цифры, дефис (как требует линтер); пустой или тот же — без изменений */
export function patchId(dialog, id) {
  const v = String(id ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return !v || v === dialog.id ? dialog : { ...clone(dialog), id: v }
}

/** Части целевой фразы (режим частей) и слова модуля: пустой список убирает поле */
export function patchTarget(dialog, { parts, words }) {
  const d = clone(dialog)
  d.target = { ...(d.target ?? {}) }
  for (const [k, v] of [['parts', parts], ['words', words]]) { if (v == null) continue; if (v.length) d.target[k] = v; else delete d.target[k] }
  return d
}

const cleanStep = s => {
  const { ru, got, fail, take, ...rest } = s ?? {}
  return { ru: String(ru ?? ''), ...(listOfAny(got).length ? { got: listOfAny(got) } : {}), ...(listOfAny(fail).length ? { fail: listOfAny(fail) } : {}), ...(take ? { take: true } : {}), ...rest } // turn / reach и прочее едет как было
}
const listOfAny = v => (Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : listOf(v))

/** Шаги просьбы Пита: fn получает текущий список и возвращает новый; пустой список убирает поле */
export function editBriefSteps(dialog, fn) {
  const d = clone(dialog)
  const steps = fn((d.scene?.brief?.steps ?? []).map(s => ({ ...s }))).map(cleanStep)
  d.scene = { ...(d.scene ?? {}), brief: { ...(d.scene?.brief ?? {}) } }
  if (steps.length) d.scene.brief.steps = steps; else delete d.scene.brief.steps
  return d
}
export const patchBriefStep = (dialog, i, patch) => editBriefSteps(dialog, list => list.map((s, k) => (k === i ? { ...s, ...patch } : s)))
export const addBriefStep = dialog => editBriefSteps(dialog, list => [...list, { ru: 'Новая задача', got: [] }])
export const removeBriefStep = (dialog, i) => editBriefSteps(dialog, list => list.filter((_, k) => k !== i))

/** Ответы, исполняющие просьбу Пита (dialog.wish.intents); пусто — просьбы нет */
export function setWish(dialog, ids) {
  const d = clone(dialog)
  if (ids.length) d.wish = { ...(d.wish ?? {}), intents: ids }; else delete d.wish
  return d
}

/** Ответы сцены первого визита — для подсказки, что можно вписать в шаг: [{ id, turn, label }] */
export const answerIds = dialog => (dialog?.turns ?? []).flatMap(t => (t.intents ?? []).filter(i => !i.retry).map(i => ({ id: i.id, turn: t.id, label: i.ideal ?? '' })))

/**
 * Репетиция из текста JSON: принимает объект урока целиком ({ steps: [...] }) или только список шагов ([...] — остальное в репетиции остаётся как было). Пустой текст убирает репетицию.
 * @returns {{ dialog: object|null, error: string|null, problems: object[] }} dialog — новый диалог; null, если JSON не читается или линтер нашёл ошибки (тогда ничего не меняем)
 */
export function setLesson(dialog, text) {
  const src = String(text ?? '').trim()
  if (!src) { const d = clone(dialog); delete d.lesson; return { dialog: d, error: null, problems: [] } }
  let raw
  try { raw = JSON.parse(src) } catch (e) { return { dialog: null, error: `JSON не читается: ${e.message}`, problems: [] } }
  const lesson = Array.isArray(raw) ? { ...(dialog.lesson && typeof dialog.lesson === 'object' ? dialog.lesson : {}), steps: raw } : raw
  const next = { ...clone(dialog), lesson }
  const problems = lintLesson(next)
  const errors = problems.filter(p => p.level === 'error')
  return errors.length ? { dialog: null, error: `Репетиция не записана — ошибок: ${errors.length}`, problems } : { dialog: next, error: null, problems }
}
