// Итог «знакомства» (первая игра нового пользователя, plan.intro) — то, чем он отличается от итога обычной игры. Зовёт директор useRaceActs ТОЛЬКО при plan.intro; обычная игра сюда не заходит.
//  • Пит не прощается («жду тебя завтра» нельзя) и никуда не зовёт: одна реплика intro_done «Отлично, теперь я знаю, с чего начать» (экран итога скрыт, пока она звучит — useRehearsalActs.doneLine);
//    во вкладку «Моя память» ведёт этап 4. Пит ещё занят (похвала последнего слова) — реплику пробуем сказать INTRO_TRIES раз. Пит остался в коробке Мии (say: null) — реплики нет.
//  • два сигнала слою знакомства (IntroOverlay.jsx):
//      onIntroResult({ plan, res, tap, ru }) — счёт игры (raceSim.reportRace) на входе в итог: из него introOutcome.js собирает уровень-сигнал, метрики и слова-ошибки;
//      onIntroSaid() — реплика итога доиграла (или её не будет): можно уводить ученика дальше, не дожидаясь кнопки экрана итога.
//    В память игра не пишет (plan.memoryWrite: false).
import { readTapMode } from '../../player/modules/rotate-phone/wordLaneHudSettings.js'
import { ruReady } from '../raceRu.js'

export const INTRO_DONE_LINE = 'intro_done'
export const INTRO_RETRY_MS = 500
export const INTRO_TRIES = 4

const hub = () => { const subs = new Set(); return { on: fn => { subs.add(fn); return () => subs.delete(fn) }, emit: info => { for (const fn of [...subs]) { try { fn(info) } catch { /* слушатель не ломает итог игры */ } } } } }
const result = hub(), said = hub(), pass = hub()
/** Подписка «ученик ответил „не знаю“»: fn(слово) → отписка */
export const onIntroPass = pass.on
export const emitIntroPass = pass.emit
/** Подписка на счёт сыгранной игры-знакомства: fn({ plan, res, tap, ru }) → отписка */
export const onIntroResult = result.on
export const emitIntroResult = result.emit
/** Подписка «реплика итога доиграла (или её не будет)»: fn() → отписка */
export const onIntroSaid = said.on
export const emitIntroSaid = said.emit

/** Реплика итога; say(id, { onEnd }) → сказана ли (null — не говорить). По концу реплики (или когда сказать не вышло) — onEnd один раз. → отмена повторных попыток */
export function sayIntroDone(say, onEnd = () => {}, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let t = 0, off = false, ended = false
  const end = () => { if (!ended && !off) { ended = true; onEnd() } }
  const go = (left = INTRO_TRIES) => {
    if (off) return
    if (!say) { end(); return }
    if (say(INTRO_DONE_LINE, { onEnd: end })) return
    if (left <= 1) { end(); return }
    t = setTimer(() => go(left - 1), INTRO_RETRY_MS)
  }
  go()
  return () => { off = true; clearTimer(t) }
}

/** Итог игры-знакомства: сигнал со счётом, реплика, сигнал «реплика доиграла». → отмена повторных попыток реплики */
export function finishIntro({ plan, res, say, tap = readTapMode(), ru = ruReady() }) {
  emitIntroResult({ plan, res, tap: !!tap, ru: !!ru })
  return sayIntroDone(say, () => emitIntroSaid())
}
