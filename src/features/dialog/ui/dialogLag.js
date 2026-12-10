// Журнал лагов сцены финала (владелец 2026-12-10: «добавь логи, ловящие лаги в сцене»): пока сцена открыта, один requestAnimationFrame меряет промежутки между кадрами.
// В журнал сцены (dialogLog.js, уходит кнопкой «📤») пишется:
//  • lag { freeze } — сразу, если кадр шёл ≥ FREEZE_MS (экран «замер»): длительность и что было на экране в этот миг (what());
//  • lag { окно } — раз в WINDOW_MS, только если в окне были медленные кадры: средний fps, сколько кадров > 50 и > 100 мс, худший кадр, что было на экране.
// Ровная сцена журнал не засоряет. Вкладка в фоне кадров не даёт — возврат из фона лагом не считается (счёт начинается заново). Цикл только считает время: стилей и DOM не трогает.
import { dlog } from './dialogLog.js'

export const SLOW_MS = 50, BAD_MS = 100, FREEZE_MS = 250, WINDOW_MS = 5000

/** what() → строка «что сейчас на экране» (фаза, Мия, подсказки, запись). → stop() */
export function startLagWatch({ what = () => '', log = dlog, raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame, doc = globalThis.document, windowMs = WINDOW_MS } = {}) {
  if (typeof raf !== 'function') return () => {}
  let id = 0, last = 0, from = 0, frames = 0, slow = 0, bad = 0, worst = 0, worstAt = ''
  const reset = t => { from = t; frames = 0; slow = 0; bad = 0; worst = 0; worstAt = '' }
  const tick = t => {
    id = raf(tick)
    if (!last || doc?.visibilityState === 'hidden') { last = t; reset(t); return }
    const d = t - last
    last = t
    frames += 1
    if (d > SLOW_MS) { slow += 1; if (d > BAD_MS) bad += 1; if (d > worst) { worst = d; worstAt = what() } }
    if (d >= FREEZE_MS) log('lag', { freeze: Math.round(d), at: what() })
    if (t - from >= windowMs) {
      if (slow) log('lag', { fps: Math.round((frames * 1000) / (t - from)), over50: slow, over100: bad, worst: Math.round(worst), at: worstAt })
      reset(t)
    }
  }
  const onVis = () => { last = 0 } // уход в фон / возврат: промежуток не считается кадром
  doc?.addEventListener?.('visibilitychange', onVis)
  id = raf(tick)
  return () => { caf?.(id); doc?.removeEventListener?.('visibilitychange', onVis) }
}

/** Что на экране сцены — по атрибутам корня (.dlg): фаза, Мия, подсказки, запись, облачко */
export function sceneWhat(root) {
  if (!root) return ''
  const q = s => root.querySelector(s)
  return [root.dataset.phase ?? '', root.dataset.mia ? `мия:${root.dataset.mia}` : '', q('.dlgSide.is-on') ? 'подсказки' : '', q('.sayMicBox--active') ? 'запись' : '', q('.dlgBubble') ? 'облачко' : '', q('.dlgSheet') ? 'чат Пита' : ''].filter(Boolean).join(' ')
}
