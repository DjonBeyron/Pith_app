// Конец финала-диалога: те же начисления, что у конца чат-урока (player/useLessonFinish.js), в том же порядке — сервер выдаёт билет только
// после completeLesson (проверяет lesson_results). Гостю — ничего на сервер: локальный XP, как демо в чат-уроке. Без lessonId (предпросмотр) начислений нет.
// Ничего не бросает. Ошибка запроса и «нет сессии» — разное: API на сбое отдаёт null / 0, а не исключение, поэтому гость определяется по сессии (viewSession),
// а сбой при живой сессии помечает итог failed — ученик видит «начисления не дошли» и может повторить (всё на сервере идемпотентно).
import { completeLesson, getProfile } from '../../../shared/api/profileApi.js'
import { viewSession } from '../../../shared/api/viewSession.js'
import { bumpStreakOnLesson } from '../../../shared/api/streakApi.js'
import { awardModuleTicket } from '../../../shared/api/ticketApi.js'
import { saveLessonStars } from '../../../shared/api/starsApi.js'
import { refreshProfile } from '../../../shared/api/profileCache.js'
import { setLocalStars } from '../../../shared/lib/lessonStars.js'
import { addLocalXp } from '../../../shared/lib/localProfile.js'
import { markFirstDay } from '../../streak/firstDaySignal.js'
import { HINT_LIMIT } from '../engine/dialogHints.js'
import { markDialogVisit } from '../../../shared/api/dialogVisitsApi.js'

export const FINISH_TIMEOUT_MS = 10000 // дольше итог не ждём: точки «печатает» не идут бесконечно
const FAILED = { guest: false, awarded: 0, ticket: null, failed: true }

/** moduleId — модуль финала (для записи визитов), visit — номер визита (1 — финал), help — глубина помощи на целевой фразе, hints — подсказки за разговор (summary.stars.hints),
 *  stars — звёзды финала (0…3), lessonXp — XP урока для гостя.
 * @returns {Promise<{ guest: boolean, awarded: number, ticket: object|null, failed?: true }>} ticket — ответ award_module_ticket ({ ok, tickets?, clean, reason? }) или null */
export async function finishDialog({ lessonId = null, finalTicket = null, hints = 0, moduleId = null, visit = 1, help = null, words = null, stars = 0, lessonXp = 0 } = {}) { // words — слова целевой фразы (для памяти при глубокой помощи)
  try {
    if (lessonId && stars >= 1) setLocalStars(lessonId, stars) // пишет только вверх; схема модуля покажет без похода на сервер
    if (visit > 1) { // повторный визит (revisit/): урок и билет уже получены — записываем визит, сервер даёт XP за него один раз
      const r = await markDialogVisit({ moduleId, visit, help, lights: hints, words })
      if (r?.ok && lessonId && stars >= 1) await saveLessonStars(lessonId, stars)
      refreshProfile()
      return { guest: r?.reason === 'guest', awarded: r?.xp ?? 0, ticket: null, ...(r?.ok ? {} : { failed: r?.reason !== 'guest' }) }
    }
    if (!(await viewSession())?.user) {
      if (lessonId && lessonXp > 0) addLocalXp(lessonXp)
      return { guest: true, awarded: lessonId ? lessonXp : 0, ticket: null }
    }
    if (!(await getProfile())) return { ...FAILED } // сессия есть, а профиль не пришёл — это сеть, а не гость
    let failed = false
    const awarded = lessonId ? await completeLesson(lessonId, { onError: () => { failed = true } }) : 0
    if (lessonId) {
      const bump = await bumpStreakOnLesson()
      if (bump?.incremented && bump.streak === 1 && (bump.longest ?? 1) === 1) markFirstDay() // самый первый закрытый день в жизни аккаунта (см. firstDaySignal.js)
    }
    const ticket = finalTicket?.moduleId ? await awardModuleTicket(finalTicket.moduleId, Math.min(hints, HINT_LIMIT)) : null // v3.3.428: билет за прохождение всегда — помощь не наказывается (сервер отказывает при hints > 3, поэтому число ограничено); 0 подсказок — по-прежнему «Чистый финал»
    if (finalTicket?.moduleId && !ticket) failed = true
    if (lessonId && moduleId) { const v = await markDialogVisit({ moduleId, visit: 1, help, lights: hints, words }); if (v?.reason === 'net') failed = true } // первый визит: от него считаются повторные (через 2 дня и через неделю)
    if (lessonId && stars >= 1) await saveLessonStars(lessonId, stars) // после completeLesson (он создаёт строку lesson_results); сервер хранит лучший результат
    refreshProfile()
    return { guest: false, awarded: awarded ?? 0, ticket: ticket ?? null, ...(failed ? { failed: true } : {}) }
  } catch {
    return { ...FAILED }
  }
}

/** finishDialog с потолком ожидания: не ответил за ms — failed (сами запросы продолжаются, повтор идемпотентен) */
export function finishInTime(args, { ms = FINISH_TIMEOUT_MS, finish = finishDialog } = {}) {
  let timer
  const late = new Promise(resolve => { timer = setTimeout(() => resolve({ ...FAILED }), ms) })
  return Promise.race([finish(args), late]).finally(() => clearTimeout(timer))
}

/** Итог после повтора: уже полученные билет и XP не «теряются» из-за того, что сервер во второй раз отвечает «уже было» */
export const mergeReward = (prev, next) => ({ ...next, awarded: Math.max(prev?.awarded ?? 0, next.awarded ?? 0), ticket: prev?.ticket?.ok ? prev.ticket : next.ticket })
