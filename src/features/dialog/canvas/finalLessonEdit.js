// Модель правки репетиции перед сценой (dialog.lesson, формат — lesson/lessonScript.js) для мини-редактора «Репетиция» вкладки «Финал» (canvas/finalTab/lesson/).
// Редактор держит ЧЕРНОВИК урока (lessonDraft) и правит его этими функциями; каждая возвращает НОВЫЙ урок, исходный не трогает. Пустое значение убирает поле — JSON не обрастает мусором,
// нетронутое поле остаётся как было (черновик без правок равен исходному уроку). В диалог черновик пишет applyLesson — только без ошибок линтера (engine/dialogLintLesson.js). Чистые функции, без React.
import { lintLesson } from '../engine/dialogLintLesson.js'
import { linesOf } from '../engine/dialogLines.js'

const clone = x => JSON.parse(JSON.stringify(x))
const isEmpty = v => v == null || v === '' || v === false || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
const put = (obj, patch) => { for (const [k, v] of Object.entries(patch)) { if (isEmpty(v)) delete obj[k]; else obj[k] = v } return obj }
/** Текст поля «по реплике на строку» → список без пустых; и обратно */
export const toLines = text => String(text ?? '').split('\n').map(x => x.trim()).filter(Boolean)
export const fromLines = v => (Array.isArray(v) ? v : v ? [v] : []).join('\n')

/** Черновик для редактора: урок диалога как есть (копия); нет урока или он битый — пустой с одним списком шагов */
export function lessonDraft(dialog) {
  const L = dialog?.lesson
  return L && typeof L === 'object' && !Array.isArray(L) ? { ...clone(L), steps: Array.isArray(L.steps) ? clone(L.steps) : [] } : { steps: [] }
}

/** Общее поле урока (intro, key, outro, idle, tries, hideTr, moduleWords, noTap) */
export const setLessonField = (lesson, patch) => put({ ...lesson }, patch)

const withStep = (lesson, i, fn) => ({ ...lesson, steps: lesson.steps.map((s, k) => (k === i ? fn({ ...s }) : s)) })
/** Поля шага: { bridge, mean, lead, turn, after, keep, solo, pick, id … } */
export const setStepField = (lesson, i, patch) => withStep(lesson, i, s => put(s, patch))
/** Часть шага-объект: ask или reply ({ text, ru, rate, hidden, silent, mean }); стала пустой — убирается целиком */
export const setStepLine = (lesson, i, field, patch) => withStep(lesson, i, s => put(s, { [field]: put({ ...(s[field] ?? {}) }, patch) }))

const freeId = (steps, want) => { const base = String(want || 'step').replace(/[^a-z0-9_-]/gi, '') || 'step', ids = steps.map(s => s?.id); if (!ids.includes(base)) return base; let n = 2; while (ids.includes(`${base}${n}`)) n++; return `${base}${n}` }
/** Новый шаг после at (нет at — в конец): пустой или готовый (stepFromLine) */
export function addStep(lesson, at = null, step = null) {
  const s = { ...(step ?? { pills: [{ en: '', ru: '' }] }) }
  s.id = freeId(lesson.steps, s.id)
  const i = at == null ? lesson.steps.length : at + 1
  return { ...lesson, steps: [...lesson.steps.slice(0, i), s, ...lesson.steps.slice(i)] }
}
export const removeStep = (lesson, i) => ({ ...lesson, steps: lesson.steps.filter((_, k) => k !== i) })
export function moveStep(lesson, i, dir) {
  const j = i + dir
  if (j < 0 || j >= lesson.steps.length) return lesson
  const steps = [...lesson.steps];[steps[i], steps[j]] = [steps[j], steps[i]]
  return { ...lesson, steps }
}
export const dupStep = (lesson, i) => addStep(lesson, i, clone(lesson.steps[i]))

// ── пилюли (ожидаемые ответы ученика) ──
const withPills = (lesson, i, fn) => withStep(lesson, i, s => {
  const was = Array.isArray(s.pills) ? s.pills : [], shown = was[s.pick]?.en // пример Пита (pick) и реплики «после пилюли» (afterPick) едут за своей пилюлей
  s.pills = fn(was.map(p => ({ ...p })))
  if (s.pick != null) { const at = s.pills.findIndex(p => p.en === shown); put(s, { pick: at > 0 ? at : 0 }) }
  if (s.afterPick) put(s, { afterPick: Object.fromEntries(Object.entries(s.afterPick).filter(([en]) => s.pills.some(p => p.en === en))) })
  return s
})
export const addPill = (lesson, i) => withStep(lesson, i, s => ({ ...s, pills: [...(Array.isArray(s.pills) ? s.pills : []), { en: '', ru: '' }] }))
export const removePill = (lesson, i, k) => withPills(lesson, i, list => list.filter((_, n) => n !== k))
export const movePill = (lesson, i, k, dir) => withPills(lesson, i, list => { const j = k + dir; if (j < 0 || j >= list.length) return list;[list[k], list[j]] = [list[j], list[k]]; return list })
/** Правка пилюли; смена английского текста переносит на новый текст и её реплику «после пилюли» */
export const setPill = (lesson, i, k, patch) => withStep(lesson, i, s => {
  const was = s.pills?.[k]?.en
  s.pills = (s.pills ?? []).map((p, n) => (n === k ? { ...p, ...patch } : p))
  if (patch.en != null && s.afterPick && was in s.afterPick && patch.en !== was) { const { [was]: text, ...rest } = s.afterPick; s.afterPick = patch.en ? { ...rest, [patch.en]: text } : rest }
  return s
})
/** Чью пилюлю показывает Пит своим примером */
export const setPick = (lesson, i, k) => withStep(lesson, i, s => { if (k > 0 || s.pick != null) s.pick = k; return s })
/** Что Пит говорит, если ученик выбрал эту пилюлю (afterPick: { 'Yes, please': 'а отказаться можно вот так' }) */
export const setAfterPick = (lesson, i, en, text) => withStep(lesson, i, s => put(s, { afterPick: put({ ...(s.afterPick ?? {}) }, { [en]: String(text ?? '').trim() }) }))

// ── пары «слово — перевод» (подсветка одним цветом) ──
const pairsOf = s => (Array.isArray(s.pairs) ? s.pairs : []).map(p => (Array.isArray(p) ? [p[0] ?? '', p[1] ?? ''] : [p?.en ?? '', p?.ru ?? '']))
export const addPair = (lesson, i) => withStep(lesson, i, s => ({ ...s, pairs: [...pairsOf(s), ['', '']] }))
export const removePair = (lesson, i, k) => withStep(lesson, i, s => put(s, { pairs: pairsOf(s).filter((_, n) => n !== k) }))
export const setPair = (lesson, i, k, at, text) => withStep(lesson, i, s => ({ ...s, pairs: pairsOf(s).map((p, n) => (n === k ? (at ? [p[0], text] : [text, p[1]]) : p)) }))

// ── сцена: откуда берутся фразы собеседника ──
/** Вопросы и предложения Мии в сцене (первый визит) для выбора в шаге: [{ text, ru, turn, label, n }] — все варианты вопроса каждого хода */
export const sceneAsks = dialog => (dialog?.turns ?? []).flatMap(t => linesOf(t.ask).map((l, n) => ({ text: l.text, ru: l.ru ?? '', turn: t.id, label: t.label ?? '', n })))

/** Все прочие реплики Мии (реакции, переспросы) — подсказка для поля «ответ собеседника»: [{ text, ru }] без повторов */
export function sceneReplies(dialog) {
  const seen = new Map()
  for (const t of dialog?.turns ?? []) for (const it of t.intents ?? []) for (const f of ['react', 'recast', 'confirm']) for (const l of linesOf(it[f])) if (!seen.has(l.text)) seen.set(l.text, { text: l.text, ru: l.ru ?? '' })
  return [...seen.values()]
}

/** Шаг из реплики сцены: фраза и перевод — из вопроса хода, пилюли — образцовые ответы хода, ведущие дальше (ideal и другие формы also, до трёх), ответ собеседника — реакция на первый из них */
export function stepFromLine(dialog, turnId, n = 0) {
  const t = (dialog?.turns ?? []).find(x => x.id === turnId)
  if (!t) return null
  const ask = linesOf(t.ask)[n] ?? linesOf(t.ask)[0]
  const moving = (t.intents ?? []).filter(i => !i.retry && i.hint !== false && i.ideal)
  const pills = (moving.length === 1 ? [moving[0].ideal, ...(moving[0].also ?? [])].map(en => ({ en, ru: en === moving[0].ideal ? moving[0].ru ?? '' : '' })) : moving.map(i => ({ en: i.ideal, ru: i.ru ?? '' }))).slice(0, 3)
  const react = linesOf(moving[0]?.react)[0]
  return { id: t.id, ...(ask ? { ask: { text: ask.text, ...(ask.ru ? { ru: ask.ru } : {}) } } : {}), pills: pills.length ? pills : [{ en: '', ru: '' }], ...(react ? { reply: { text: react.text, ...(react.ru ? { ru: react.ru } : {}) } } : {}) }
}

// ── проверка и запись ──
/** Замечания линтера к черновику, разложенные по карточкам: { all, general: [...], steps: { номер шага: [...] }, errors } */
export function lessonProblems(dialog, lesson) {
  const all = lesson.steps.length ? lintLesson({ ...dialog, lesson }) : [] // без шагов запись уберёт репетицию — это не ошибка
  const steps = {}, general = []
  for (const p of all) { const m = /^lesson\.steps\[(\d+)\]/.exec(p.path); if (m) (steps[m[1]] ??= []).push(p); else general.push(p) }
  return { all, general, steps, errors: all.filter(p => p.level === 'error').length }
}

/** Записать черновик в диалог: только без ошибок. Урок без шагов убирает репетицию. @returns {{ dialog: object|null, problems }} */
export function applyLesson(dialog, lesson) {
  if (!lesson.steps.length) { const d = clone(dialog); delete d.lesson; return { dialog: d, problems: [] } }
  const problems = lintLesson({ ...dialog, lesson })
  return { dialog: problems.some(p => p.level === 'error') ? null : { ...clone(dialog), lesson: clone(lesson) }, problems }
}
