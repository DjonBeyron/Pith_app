// Простой ученика на шаге «ты» (lessonRun.js): через NUDGE_MS без касаний и голоса кружок перевода начинает пульсировать (как кнопка перевода в кафе, IDLE_MS = 4140), через IDLE_SAY_MS Пит напоминает, что делать.
export const NUDGE_MS = 4140, IDLE_SAY_MS = 12000
const AGAIN_MS = 500 // голос идёт кусками много раз в секунду — таймеры перезаводим не чаще

export function createIdle({ setTimer, clearTimer, onNudge, onRemind }) {
  let a = 0, b = 0, say = false, at = -Infinity, on = false
  const clear = () => { clearTimer(a); clearTimer(b); a = 0; b = 0 }
  function start() {
    clear(); onNudge(false)
    a = setTimer(() => onNudge(true), NUDGE_MS)
    if (say) b = setTimer(onRemind, IDLE_SAY_MS)
  }
  return {
    /** Начать отсчёт заново; remind — после долгого молчания позвать напоминание */
    arm(remind) { say = !!remind; on = true; start() },
    /** Ученик говорит (ms — время куска звука): отсчёт сначала */
    voice(ms) { if (on && ms - at >= AGAIN_MS) { at = ms; start() } },
    stop() { on = false; clear(); onNudge(false) },
  }
}
