// Замечания владельца к финалу-диалогу из «Разбора» (v3.3.503) — та же система, что в «Разборе урока»: замечание пишется к конкретной реплике Мии или ответу ученика
// (или общее), копится в localStorage браузера (ключ по id диалога) и уходит в GitHub, ветка logs, файлом `pithy-final-notes-<id>.json` — владелец пишет «читай лог».
// В файле: замечания по порядку (где: ход, ответ, вид реплики; цитата; путь — какие ответы были выбраны до этого места; шаблон и текст) и сам диалог целиком. Чистые функции.
export const FINAL_NOTES_FORMAT = 'pithy-final-notes'
export const notesKey = id => `pithy-final-notes:${id ?? 'empty'}`

export function loadFinalNotes(id, store = globalThis.localStorage) {
  try { const d = JSON.parse(store?.getItem(notesKey(id)) ?? 'null'); return Array.isArray(d) ? d : [] } catch { return [] }
}

export function saveFinalNotes(id, notes, store = globalThis.localStorage) {
  try { if (notes.length) store?.setItem(notesKey(id), JSON.stringify(notes)); else store?.removeItem(notesKey(id)) } catch { /* хранилища нет — замечания живут до закрытия вкладки */ }
}

let seq = 0
/** Новое замечание. at — { visit, ref ('ask:<ход>' | 'say:<ход>:<ответ>' | null — общее), turn, who: 'mia' | 'you', kind, quote, path: [выбранные до этого ответы] } */
export const makeNote = (at, template, text) => ({ id: `fn-${Date.now().toString(36)}-${(seq++).toString(36)}`, ...(at ?? { ref: null }), template: template || '', text: String(text ?? '').trim() })

const whereOf = n => (n.ref ? `${n.visit === 2 ? 'визит 2, ' : ''}ход «${n.turn ?? '?'}», ${n.who === 'you' ? 'ответ ученика' : `Мия (${n.kind ?? 'реплика'})`}` : 'общее')

/** Файл для GitHub: замечания по порядку и диалог целиком */
export function buildFinalNotes({ dialog, notes }) {
  return {
    format: FINAL_NOTES_FORMAT, version: 1, id: dialog?.id ?? null, title: dialog?.title ?? '',
    hint: 'notes: замечания владельца из «Разбора» финала. ref — нода холста (ask:<ход> — вопрос Мии, say:<ход>:<ответ> — ответ ученика и реакция на него), quote — реплика, к которой замечание, path — ответы ученика, выбранные в разборе до этого места. Замечание про этот диалог — править dialog; общего характера — свод правил финала (finalRules.js).',
    notes: notes.map((n, i) => ({ order: i + 1, where: whereOf(n), ref: n.ref ?? null, visit: n.visit ?? 1, quote: n.quote ?? '', path: n.path ?? [], template: n.template || '', comment: n.text || '' })),
    dialog: dialog ?? null,
  }
}

/** Комментарий к отправке: шапка `[финал <id>, разбор]` и замечания строками — читается без открытия файла */
export function notesComment(dialog, notes, extra = '') {
  const lines = notes.map((n, i) => `${i + 1}. ${whereOf(n)}${n.quote ? ` — «${n.quote}»` : ''}: ${[n.template, n.text].filter(Boolean).join(': ')}`)
  return [`[финал ${dialog?.id ?? ''}, разбор] замечаний: ${notes.length}`, ...lines, extra.trim()].filter(Boolean).join('\n')
}
