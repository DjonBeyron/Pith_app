import { useState, useEffect, useCallback } from 'react'
import { listDialogVisits } from '../../../shared/api/dialogVisitsApi.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { loadScript } from '../../../shared/lib/lessonsApi.js'
import { localToday } from '../../review/reviewDecks.js'
import { dueVisits, visitDialog } from '../../dialog/revisit/dialogRevisit.js'

// Повторный визит в сцену финала для «Моей памяти» (dialog/revisit/dialogRevisit.js): какие визиты открыты сегодня и диалог первого из них.
// Диалог лежит в сценарии финального урока модуля (lessons.script.pitDialog); визит 2 без второго содержания у диалога пропускается.
// on — вкладка видна; reload() — перечитать после прохождения. → { visit: { moduleId, visit, dialog } | null, reload }. Ничего не бросает.
export async function findRevisit({ visits = listDialogVisits, curricula = loadCurricula, script = loadScript, today = localToday() } = {}) {
  const due = dueVisits(await visits(), today)
  if (!due.length) return null
  const mods = new Map((await curricula() ?? []).map(m => [String(m.id), m]))
  for (const d of due) {
    const lessonId = mods.get(String(d.moduleId))?.lesson_ids?.at(-1)
    if (!lessonId) continue
    const dialog = visitDialog((await script(lessonId))?.script?.pitDialog ?? null, d.visit)
    if (dialog) return { moduleId: d.moduleId, visit: d.visit, dialog }
  }
  return null
}

export function useRevisit(on) {
  const [visit, setVisit] = useState(null)
  const [rev, setRev] = useState(0)
  useEffect(() => {
    if (!on) return undefined
    let live = true
    findRevisit().then(v => { if (live) setVisit(v) }, () => { if (live) setVisit(null) })
    return () => { live = false }
  }, [on, rev])
  const reload = useCallback(() => setRev(n => n + 1), [])
  return { visit, reload }
}
