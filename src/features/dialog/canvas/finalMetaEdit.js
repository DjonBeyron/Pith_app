// Правка «обвязки» финала-диалога из боковой панели «Сцена» холста (FinalSceneForm.jsx): id, части и слова целевой фразы, шаги просьбы Пита (scene.brief.steps),
// ответы, исполняющие просьбу (dialog.wish), и репетиция (dialog.lesson — пока JSON-ом, с проверкой линтера). Каждая функция возвращает НОВЫЙ диалог. Чистые функции, без React.
import { lintLesson } from '../engine/dialogLintLesson.js'
import { markInherited } from '../dialogVoiceInherit.js'
import { lintOwn } from '../engine/dialogLintOwn.js'

const clone = x => JSON.parse(JSON.stringify(x))
/** «a, b ,c» → ['a', 'b', 'c'] и обратно — для полей-списков (id ответов, части фразы) */
export const listOf = text => String(text ?? '').split(',').map(x => x.trim()).filter(Boolean)
export const listText = list => (Array.isArray(list) ? list : []).join(', ')

/** id финала: латиница, цифры, дефис (как требует линтер); пустой или тот же — без изменений. Озвучка остаётся рабочей, но помечается унаследованной:
 *  файлы принадлежат прежнему id, новый финал их не удаляет (dialogVoiceInherit.js). Метка версии образца (sampleRev) снимается — это уже не образец */
export function patchId(dialog, id) {
  const v = String(id ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  if (!v || v === dialog.id) return dialog
  const { sampleRev: _rev, ...rest } = clone(dialog)
  return { ...rest, id: v, ...(rest.voice ? { voice: markInherited(rest.voice) } : {}) }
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

/** Ответы, исполняющие просьбу Пита (dialog.wish.intents); пусто — списка нет (без подробного разбора — и просьбы нет) */
export function setWish(dialog, ids) {
  const d = clone(dialog)
  const { intents: _old, ...rest } = d.wish ?? {} // подробный разбор заказа (misses / item / doneExtra) остаётся и без списка ответов
  if (ids.length) d.wish = { ...rest, intents: ids }; else if (Object.keys(rest).length) d.wish = rest; else delete d.wish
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

const ORDER_KEYS = ['misses', 'item', 'doneExtra']
/** Подробный разбор заказа как объект для правки: { misses, item, doneExtra } (чего нет — того нет) */
export const wishOrder = dialog => Object.fromEntries(ORDER_KEYS.filter(k => dialog?.wish?.[k] != null).map(k => [k, dialog.wish[k]]))

/**
 * Подробный разбор заказа из текста JSON: { misses: [{ unless, cases: [{ got, text }] }], item: { name, before, after }, doneExtra }. Пустой текст или {} убирает разбор
 * (список ответов wish.intents остаётся). Записывается только без ошибок линтера (ответы существуют в сцене, у случаев есть текст).
 * @returns {{ dialog: object|null, error: string|null, problems: object[] }}
 */
export function setWishOrder(dialog, text) {
  const src = String(text ?? '').trim()
  let raw = {}
  if (src) { try { raw = JSON.parse(src) } catch (e) { return { dialog: null, error: `JSON не читается: ${e.message}`, problems: [] } } }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { dialog: null, error: 'Нужен объект { misses, item, doneExtra }', problems: [] }
  const extra = Object.keys(raw).filter(k => !ORDER_KEYS.includes(k))
  if (extra.length) return { dialog: null, error: `Лишние поля: ${extra.join(', ')} — здесь только misses, item, doneExtra`, problems: [] }
  const next = clone(dialog)
  const wish = { ...(next.wish ?? {}) }
  for (const k of ORDER_KEYS) { if (raw[k] == null || raw[k] === '') delete wish[k]; else wish[k] = raw[k] }
  if (Object.keys(wish).length) next.wish = wish; else delete next.wish
  const problems = lintOwn(next).filter(p => p.path.startsWith('wish.'))
  const errors = problems.filter(p => p.level === 'error')
  return errors.length ? { dialog: null, error: `Разбор заказа не записан — ошибок: ${errors.length}`, problems } : { dialog: next, error: null, problems }
}
