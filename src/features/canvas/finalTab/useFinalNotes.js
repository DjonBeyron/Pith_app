import { useCallback, useEffect, useState } from 'react'
import { loadFinalNotes, saveFinalNotes, makeNote, buildFinalNotes, notesComment } from '../../dialog/review/finalNotes.js'
import { sendLogs } from '../../../shared/lib/logUpload.js'

/** Отправка замечаний в GitHub (ветка logs) для SendLogButton: текст замечаний комментарием + файл pithy-final-notes-<id>.json */
export const sendFinalNotes = (dialog, notes) => (comment, opts) => sendLogs({ comment: notesComment(dialog, notes, comment), ...opts, journal: { name: `pithy-final-notes-${dialog?.id ?? 'empty'}.json`, text: JSON.stringify(buildFinalNotes({ dialog, notes }), null, 2) }, debugLines: [], last: null })

/** Замечания «Разбора» финала: список в localStorage по id диалога. has(ref, quote) — есть ли замечание к этой реплике */
export function useFinalNotes(dialogId) {
  const [notes, setNotes] = useState(() => loadFinalNotes(dialogId))
  useEffect(() => { setNotes(loadFinalNotes(dialogId)) }, [dialogId]) // eslint-disable-line react-hooks/set-state-in-effect
  const put = useCallback(fn => setNotes(l => { const n = fn(l); saveFinalNotes(dialogId, n); return n }), [dialogId])
  const add = useCallback((at, template, text, after = null) => put(l => [...l, makeNote(at, template, text, after)]), [put])
  const remove = useCallback(id => put(l => l.filter(n => n.id !== id)), [put])
  const clear = useCallback(() => put(() => []), [put])
  const has = useCallback((ref, quote) => notes.some(n => n.ref === ref && n.quote === quote), [notes])
  return { notes, add, remove, clear, has }
}
