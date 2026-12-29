// Когда предлагать игру-знакомство (решения владельца 2026-12-28, заменили правило 2026-12-02 «по сигналу трудности»): первой, как можно раньше — до вкладки «Моя память» и до уроков.
// Расписание и замок считает модель shared/lib/intro/introState.introDecision; здесь — ответ для ленты (этап 3) одним вызовом:
//  • первое посещение — приглашение и замок (никуда не уйти, пока не сыграл или не сказал «не сейчас»);
//  • «не сейчас» — повтор на следующий день, потом ещё через день, дальше только вручную;
//  • действующий ученик (existing) — без приглашения и замка, по желанию; контрольная группа (control) — не предлагаем вовсе;
//  • страховки: игра не собирается (ready.ok !== true) — ни приглашения, ни замка; вторая сессия без игры — замка нет (introState.introVisit).
// Чистая функция; показ и текст приглашения — лента.
import { introDecision } from '../../../shared/lib/intro/introState.js'

/** → { ok (показать приглашение), lock, manual, story, reason: null | 'done' | 'played' | 'not_ready' | 'existing' | 'manual' | 'later' | 'control' } */
export function introOffer({ state = null, ready = null, existing = false, control = false, now = Date.now() } = {}) {
  if (control) return { ok: false, lock: false, manual: false, story: false, reason: 'control' }
  const { offer, ...d } = introDecision(state, { now, existing, ready })
  return { ok: offer, ...d }
}
