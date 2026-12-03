// Правка чата вокруг сцены с холста финала: сообщения Пита до кафе (dialog.intro — первый визит, dialog.revisit.intro — второй), подпись кнопки перехода (scene.go),
// мини-чат Пита в сцене (dialog.pit: приветствие и подколки перед подсказкой), заготовки разбора после кафе (dialog.outro). Возвращают НОВЫЙ диалог. Чистые функции.
import { chatBefore } from './finalParts.js'

const clone = x => JSON.parse(JSON.stringify(x))
const bare = m => (m.kind === 'circle' ? { kind: 'circle', lines: (m.lines ?? []).filter(Boolean) } : m.kind === 'rules' ? { kind: 'rules' } : { kind: m.kind ?? 'text', text: m.text ?? '', ...(m.tone ? { tone: m.tone } : {}) })

/** Сообщения до кафе списком для правки: свои или стандартные, уже без служебных id */
export const introList = (dialog, visit) => chatBefore(dialog, visit).messages.map(bare)

/** Записать список сообщений до кафе; пустой список возвращает стандартные */
export function setIntro(dialog, visit, list) {
  const d = clone(dialog)
  const clean = (list ?? []).map(bare)
  if (visit === 2) { d.revisit ??= { brief: { ru: '' }, turns: [] }; if (clean.length) d.revisit.intro = clean; else delete d.revisit.intro } else if (clean.length) d.intro = clean; else delete d.intro
  return d
}

const edit = (dialog, visit, fn) => { const list = introList(dialog, visit); fn(list); return setIntro(dialog, visit, list) }

export const patchChat = (dialog, visit, i, patch) => edit(dialog, visit, l => { if (l[i]) l[i] = bare({ ...l[i], ...patch }) })
export const addChat = (dialog, visit, after) => edit(dialog, visit, l => { l.splice(after + 1, 0, { kind: 'text', text: 'новое сообщение' }) })
export const removeChat = (dialog, visit, i) => edit(dialog, visit, l => { if (l.length > 1) l.splice(i, 1) })
export const moveChat = (dialog, visit, i, dir) => edit(dialog, visit, l => { const j = i + dir; if (l[i] && l[j]) [l[i], l[j]] = [l[j], l[i]] })
export const resetIntro = (dialog, visit) => setIntro(dialog, visit, [])

/** Подпись кнопки перехода из чата в сцену; пустая — стандартная */
export function patchGo(dialog, label) { const d = clone(dialog); d.scene ??= {}; if (String(label ?? '').trim()) d.scene.go = label; else delete d.scene.go; return d }

/** Мини-чат Пита в сцене: приветствие (hello) и подколки перед подсказкой по ступеням (tease: { 1, 2, 3, pick } — списки строк); пустое — стандартное */
export function patchPit(dialog, { hello, tease } = {}) {
  const d = clone(dialog)
  d.pit ??= {}
  if (hello != null) { if (hello.trim()) d.pit.hello = hello; else delete d.pit.hello }
  if (tease) { d.pit.tease = { ...(d.pit.tease ?? {}) }; for (const [k, v] of Object.entries(tease)) { const list = (v ?? []).map(x => String(x).trim()).filter(Boolean); if (list.length) d.pit.tease[k] = list; else delete d.pit.tease[k] } if (!Object.keys(d.pit.tease).length) delete d.pit.tease }
  if (!Object.keys(d.pit).length) delete d.pit
  return d
}

/** Заготовка разбора после кафе; пустая — стандартная */
export function patchOutro(dialog, key, text) {
  const d = clone(dialog)
  d.outro = { ...(d.outro ?? {}) }
  if (String(text ?? '').trim()) d.outro[key] = text; else delete d.outro[key]
  if (!Object.keys(d.outro).length) delete d.outro
  return d
}
