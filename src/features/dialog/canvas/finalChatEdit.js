// Правка чата вокруг сцены с холста финала: сообщения Пита до кафе (dialog.intro — первый визит, dialog.revisit.intro — второй), подпись кнопки перехода (scene.go),
// мини-чат Пита в сцене (dialog.pit: приветствие и подколки перед подсказкой), заготовки разбора после кафе (dialog.outro). Возвращают НОВЫЙ диалог. Чистые функции.
import { chatBefore } from './finalParts.js'

const clone = x => JSON.parse(JSON.stringify(x))
const bare = m => (m.kind === 'circle' ? { kind: 'circle', lines: (m.lines ?? []).filter(Boolean) } : m.kind === 'rules' ? { kind: 'rules' } : { kind: m.kind ?? 'text', text: m.text ?? '', ...(m.tone ? { tone: m.tone } : {}) })

/** Сообщения до кафе списком для правки: свои или стандартные, уже без служебных id и без тех, что плеер ставит сам (auto) */
export const introList = (dialog, visit) => chatBefore(dialog, visit).messages.filter(m => !m.auto).map(bare)

/** То же, но со всеми полями сообщений автора (tone, bare…): с этим сравнивает обратная сборка холста, чтобы не трогать вступление без правок */
export const introRaw = (dialog, visit) => chatBefore(dialog, visit).messages.filter(m => !m.auto).map(msg => { const { id: _id, auto: _a, ...m } = msg; return m })

/** Записать список сообщений до кафе; пустой список возвращает стандартные */
export function setIntro(dialog, visit, list) {
  const d = clone(dialog)
  const clean = (list ?? []).map(bare)
  if (visit === 2) { d.revisit ??= { brief: { ru: '' }, turns: [] }; if (clean.length) d.revisit.intro = clean; else delete d.revisit.intro } else if (clean.length) d.intro = clean; else delete d.intro
  return d
}

/** Подпись кнопки перехода из чата в сцену; пустая — стандартная */
export function patchGo(dialog, label) { const d = clone(dialog); d.scene ??= {}; if (String(label ?? '').trim()) d.scene.go = label; else delete d.scene.go; return d }

/** Заготовка разбора после кафе; пустая — стандартная */
export function patchOutro(dialog, key, text) {
  const d = clone(dialog)
  d.outro = { ...(d.outro ?? {}) }
  if (String(text ?? '').trim()) d.outro[key] = text; else delete d.outro[key]
  if (!Object.keys(d.outro).length) delete d.outro
  return d
}
