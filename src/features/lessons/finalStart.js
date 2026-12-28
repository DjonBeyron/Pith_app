// Старт урока с финалом-диалогом: повторный вход по живому чекпойнту не вызывает start_lesson второй раз (энергия за этот заход уже учтена, серверная сессия урока осталась).
// «Уже стартовали» помечается только по настоящему ответу сервера (в нём есть energy): после сбоя сети start_lesson обязан повториться — без серверной сессии XP не начислится.
import { startLesson } from '../../shared/api/profileApi.js'
import { checkpointKey, readCheckpoint, saveCheckpoint } from '../dialog/checkpoint/finalCheckpoint.js'

export const finalStarted = (userId, lessonId) => !!userId && !!readCheckpoint(checkpointKey({ userId, lessonId }))?.started

export function finalStartApi(userId, isDialog, api = startLesson) {
  if (!isDialog || !userId) return api
  return async lessonId => {
    if (finalStarted(userId, lessonId)) return { ok: true, resumed: true }
    const res = await api(lessonId)
    if (res?.ok !== false && typeof res?.energy === 'number') saveCheckpoint(checkpointKey({ userId, lessonId }), { started: true })
    return res
  }
}
