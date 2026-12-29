import { readIntro, writeIntro, patchResult } from '../../shared/lib/intro/introState.js'
import { saveIntro } from '../../shared/api/introApi.js'
import { applyLevelSignal, levelSync } from '../../shared/lib/level/levelFeed.js'

// Уровень из игры-знакомства (этап 5): итог игры несёт сигнал (result.signal, pitrace/intro/introResult.introSignal — каждое слово
// своё наблюдение по оси словаря или слуха), он один раз применяется к профилю уровня (shared/lib/level/), по уровню лента ставит
// фразы (features/feed/feedLevelFit.js). Отметка «учтено» живёт в самом итоге: result.levelAt (когда) и result.levelFor (кому:
// 'guest' или id аккаунта) — вместе с итогом она лежит на устройстве и в профиле (intro_result), поэтому повторное открытие,
// рассказ с начала и второе устройство сигнал второй раз не применяют.
// Гость → аккаунт: уровень гостя переносит сама модель уровня (levelFeed.syncProfile) — но только в ПУСТОЙ профиль; если в аккаунте
// уровень уже был, берётся он, а уровень гостя отбрасывается. Тогда итог игры гостя применяется к уровню аккаунта заново (это не
// «дважды»: прежний результат применения отброшен вместе с уровнем гостя).

export const GUEST = 'guest'

/**
 * Что делать с уровнем при таком состоянии знакомства. uid — вошедший (null — гость). Чистая функция.
 * → 'apply' (сигнал ещё не учтён) | 'claim' (учтён гостем, теперь вошёл: проверить перенос) | null (нечего делать)
 */
export function levelPlan(state, uid = null) {
  const r = state?.result
  if (!r || (state.step !== 'played' && state.step !== 'done')) return null
  if (!r.signal || !Array.isArray(r.signal.obs) || !r.signal.obs.length) return null
  if (state.owner && state.owner !== (uid ?? state.owner)) return null // итог другого аккаунта
  if (!r.levelAt) return uid || !state.owner ? 'apply' : null          // вышел из аккаунта: итог — аккаунта, гостю не применяем
  return uid && r.levelFor === GUEST ? 'claim' : null
}

const mark = (uid, now) => writeIntro(patchResult(readIntro(), { levelAt: now, levelFor: uid ?? GUEST }))

let busy = false // идёт разбор переноса гостя (ждём чтения профиля уровня)

/**
 * Применить уровень игры, если ещё не применён. Зовёт хук знакомства при каждом изменении состояния (и после игры, и при открытии
 * приложения, и после входа) — повторный вызов ничего не делает. Отметка пишется на устройство синхронно, ДО применения: слушатели
 * уровня (лента) уже видят, что уровень опирается на игру. → Promise<состояние | null> (null — ничего не менялось)
 */
export async function syncIntroLevel(uid = null, { now = Date.now(), deps = {} } = {}) {
  const apply = deps.apply ?? applyLevelSignal, sync = deps.sync ?? levelSync, save = deps.save ?? saveIntro
  const state = readIntro()
  const plan = levelPlan(state, uid)
  if (!plan || busy) return null
  if (plan === 'apply') {
    const next = mark(uid, now)
    apply(state.result.signal)
    return save(next)
  }
  busy = true
  try {
    const how = await sync(uid)
    if (!how || levelPlan(readIntro(), uid) !== 'claim') return null // профиль уровня не читали (или всё изменилось) — в следующий раз
    const fresh = readIntro()
    const next = mark(uid, fresh.result.levelAt)
    if (how === 'fetched') apply(fresh.result.signal) // уровень гостя отброшен: итог игры — к уровню аккаунта
    return save(next)
  } finally { busy = false }
}
