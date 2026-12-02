// Конец финала-диалога: те же начисления, что у конца чат-урока (player/useLessonFinish.js), в том же порядке — сервер выдаёт билет только
// после completeLesson (проверяет lesson_results). Гостю — ничего на сервер (локальный XP как демо в чат-финале здесь не копим: финал-диалог
// доступен залогиненному, а гостя тест-экран просто закроет). Без lessonId (предпросмотр) начислений нет. Ничего не бросает: сбой сети = «как будто 0».
import { completeLesson, getProfile } from '../../../shared/api/profileApi.js'
import { bumpStreakOnLesson } from '../../../shared/api/streakApi.js'
import { awardModuleTicket } from '../../../shared/api/ticketApi.js'
import { refreshProfile } from '../../../shared/api/profileCache.js'
import { markFirstDay } from '../../streak/firstDaySignal.js'
import { HINT_LIMIT } from '../engine/dialogHints.js'

/** @returns {Promise<{ guest: boolean, awarded: number, ticket: object|null }>} ticket — ответ award_module_ticket ({ ok, tickets?, clean, reason? }) или null */
export async function finishDialog({ lessonId = null, finalTicket = null, hints = 0 } = {}) {
  try {
    const profile = await getProfile()
    if (!profile) return { guest: true, awarded: 0, ticket: null }
    const awarded = lessonId ? await completeLesson(lessonId) : 0
    if (lessonId) {
      const bump = await bumpStreakOnLesson()
      if (bump?.incremented && bump.streak === 1 && (bump.longest ?? 1) === 1) markFirstDay() // самый первый закрытый день в жизни аккаунта (см. firstDaySignal.js)
    }
    const ticket = finalTicket?.moduleId ? await awardModuleTicket(finalTicket.moduleId, Math.min(hints, HINT_LIMIT)) : null // v3.3.428: билет за прохождение всегда — помощь не наказывается (сервер отказывает при hints > 3, поэтому число ограничено); 0 подсказок — по-прежнему «Чистый финал»
    refreshProfile()
    return { guest: false, awarded: awarded ?? 0, ticket: ticket ?? null }
  } catch {
    return { guest: false, awarded: 0, ticket: null, failed: true }
  }
}
