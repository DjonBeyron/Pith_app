import { useEffect, useState } from 'react'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'

/** Модуль, у которого открытый в канвасе урок — финал (последний урок модуля из двух и более). Нет такого — null. Нужен, чтобы вкладка «Финал» открывалась сама. */
export function finalModuleOf(rows, lessonId) {
  if (!lessonId) return null
  return (rows ?? []).find(r => (r.lesson_ids ?? []).length > 1 && r.lesson_ids.at(-1) === lessonId)?.id ?? null
}

export function useFinalModule(lessonId) {
  const [found, setFound] = useState({ lessonId: null, moduleId: null })
  useEffect(() => {
    let live = true
    if (!lessonId) return undefined
    loadCurricula().then(rows => { if (live) setFound({ lessonId, moduleId: finalModuleOf(rows, lessonId) }) }).catch(() => {})
    return () => { live = false }
  }, [lessonId])
  return found.lessonId === lessonId ? found.moduleId : null
}
