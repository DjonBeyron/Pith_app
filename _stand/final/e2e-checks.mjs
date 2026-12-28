// Общие проверки сценариев сквозного прогона
import assert from 'node:assert/strict'

export const ONCE = { complete_lesson: 1, award_module_ticket: 1, dialog_visit_done: 1, save_lesson_stars: 1, bump_streak_on_lesson: 1 }

/** Прошёл до конца: «пройдено» ровно раз, начисления ровно по разу, чекпойнт стёрт */
export async function finished(api, v, { stars = 3, awards = ONCE } = {}) {
  assert.equal(v.passed, 1, `отметка «пройдено»: ${v.passed}, выходов ${v.closed}`)
  assert.equal(v.done.length, 1, `итог сцены пришёл ${v.done.length} раз`)
  assert.equal(v.done[0].stars, stars, `звёзды ${v.done[0].stars}, ждали ${stars} (подсказок ${v.done[0].hints})`)
  if (awards) assert.deepEqual(api.awards(), awards, 'начисления')
  assert.equal(await api.checkpoint(), null, 'чекпойнт не стёрт после начисления')
}
export const straight = (opts, plan = {}) => async api => finished(api, await api.drive({ ...plan }), opts)

/** Вкладку свернули / вернули (как на телефоне: visibilitychange) */
export const visibility = (page, state) => page.evaluate(v => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' })
  document.dispatchEvent(new Event('visibilitychange'))
}, state)

export const chatBack = page => page.locator('.lessonPlayer button[aria-label="Закрыть"]').first().click({ timeout: 4000 })
