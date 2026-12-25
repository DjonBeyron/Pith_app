// Звук «печатает» у длинных точек (чат финала). ПРАВИЛО ВЛАДЕЛЬЦА (2026-12-25, для всего приложения): звук печатания звучит ОДИН раз на появление точек и не повторяется —
// если точки держатся дольше, дольше идёт только их анимация. Опоздавший старт глушится, при уходе точек звук останавливается (shared/lib/soundGate.js).
import { playSound } from '../../../shared/lib/sounds.js'
import { soundGate } from '../../../shared/lib/soundGate.js'

export const MAX_LATE_MS = 250

/** Один «печатает» с воротами опоздания. Возвращает остановку (точки ушли — звук глушится) */
export function loopTyping(_until, { play = playSound, gateOf = soundGate } = {}) {
  const gate = gateOf(MAX_LATE_MS)
  play('typing-1', 'печатает', { gate })
  return () => gate?.cancel()
}
