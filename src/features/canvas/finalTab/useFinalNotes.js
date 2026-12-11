import { useCallback, useEffect, useState } from 'react'
import { loadFinalNotes, saveFinalNotes, makeNote } from '../../dialog/review/finalNotes.js'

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
