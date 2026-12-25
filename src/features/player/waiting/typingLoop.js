// Звук «печатает» на всё время длинных точек (чат финала): «ту-ту-ту», короткая пауза, снова. Повтор не начинается, если не успеет доиграть до конца точек;
// опоздавший старт глушится, а при уходе точек звук останавливается (shared/lib/soundGate.js) — после прихода сообщения он не звучит. Уроки этим не пользуются.
import { playSound } from '../../../shared/lib/sounds.js'
import { soundGate } from '../../../shared/lib/soundGate.js'

export const TYPING_SOUND_MS = 1150 // длина typing-1.mp3
export const TYPING_GAP_MS = 250
export const MAX_LATE_MS = 250
const MAX_REPEATS = 6 // точки без срока (ждём итог с сервера) не тарахтят бесконечно

/** until() — performance.now() конца точек (Infinity — срока нет). Возвращает остановку */
export function loopTyping(until, { play = playSound, gateOf = soundGate, now = () => performance.now() } = {}) {
  let gate = null, timer = 0, count = 0
  const tick = () => {
    if (count > 0 && (count >= MAX_REPEATS || until() - now() < TYPING_SOUND_MS)) return
    count += 1
    gate = gateOf(MAX_LATE_MS)
    play('typing-1', 'печатает', { gate })
    timer = setTimeout(tick, TYPING_SOUND_MS + TYPING_GAP_MS)
  }
  tick()
  return () => { clearTimeout(timer); gate?.cancel() }
}
