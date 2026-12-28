import { useEffect, useState } from 'react'
import { loadCurricula } from '../../shared/lib/curriculaApi.js'
import { weekKey, MODULE_DONE_WEEK_KEY } from '../race/useRaceState.js'

const MODULE_WAIT_MS = 4000

/** Финал ли это модуля и что за него положено: модуль визитов и билет (билет — не в про-модуле; гостю ничего) */
export function finalRewards({ lessonId, user, module }) {
  const isFinal = !!user && !!module && module.lessonIds?.length > 0 && lessonId === module.lessonIds[module.lessonIds.length - 1]
  return { moduleId: isFinal ? module.id : null, finalTicket: isFinal && !module.isPro ? { moduleId: module.id } : null }
}

/** Модуль, у которого этот урок — финал (урок открыт по ссылке, вне схемы) */
export async function findFinalModule(lessonId, load = loadCurricula) {
  const m = (await load()).find(r => !r.is_pro && r.lesson_ids?.length && r.lesson_ids[r.lesson_ids.length - 1] === lessonId)
  return m ? { id: m.id, lessonIds: m.lesson_ids, isPro: false } : null
}

/** undefined — ещё ищем (билет и визиты должны быть известны до открытия чата), null — не финал модуля или не нашли */
export function useFinalModule(lessonId, on) {
  const [found, setFound] = useState(undefined)
  useEffect(() => {
    if (!on) return undefined
    let live = true
    const late = new Promise(r => setTimeout(r, MODULE_WAIT_MS, null))
    Promise.race([findFinalModule(lessonId).catch(() => null), late]).then(m => { if (live) setFound(m) })
    return () => { live = false }
  }, [lessonId, on])
  return found
}

export const markModuleDoneWeek = () => localStorage.setItem(MODULE_DONE_WEEK_KEY, weekKey()) // пометка для попапа «доступна супергонка»
