import { dialogHeader } from './dialogLog.js'
import { getSoundLog } from '../../../shared/lib/soundTrace.js'
import { onSoundPlayed, onSoundDropped, soundCtxState } from '../../../shared/lib/sounds.js'
import { gameMicAlive, isGameMicIdle } from '../../../shared/lib/gameMic.js'
import { openMicCount } from '../../../shared/lib/micRegistry.js'
import { describe as describeContexts } from '../../../shared/lib/audioContextRegistry.js'

// Журнал ЧАТА финала (владелец 2026-12-21: «звуки в чате сломались, сделай лог»): что и когда появилось на экране (точки «печатает», сообщения, панель выбора, касания)
// и что и когда прозвучало. Отправляется кнопкой «📤» в чате (админ) файлом pithy-chat-…; в конце — трассировка звуков интерфейса (soundTrace.js): запрос, через сколько зазвучал, доиграл ли.
const MAX = 600
let lines = [], t0 = 0
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
export function clogReset(info = {}) { lines = []; t0 = now(); clog('start', info) }
export function clog(kind, data = '') {
  lines.push(`${String(Math.round(now() - t0)).padStart(7)} ms  ${String(kind).padEnd(5)} ${typeof data === 'string' ? data : JSON.stringify(data)}`)
  if (lines.length > MAX) lines.shift()
}
/** Микрофон глазами приложения (владелец 2026-12-21: «в чате горит микрофон»): поток игры и сколько всего открытых потоков страницы. «нет, потоков 0» при горящей точке iPhone — микрофон держит не приложение (диктовка клавиатуры) */
export const micLine = () => { try { return `игровой поток ${gameMicAlive() ? (isGameMicIdle() ? 'жив, выключен' : 'ЖИВ И ВКЛЮЧЁН') : 'нет'}, открытых потоков ${openMicCount()}` } catch { return 'неизвестно' } }
/** Звук глазами приложения (владелец 2026-12-23: «после репетиции звуки интерфейса тихие»): тип аудиосессии iPhone и все живые AudioContext страницы. Тихий вывод = сессия записи: тип не auto/playback или остался контекст игры */
export const audioLine = (nav = globalThis.navigator) => { try { return `сессия ${nav?.audioSession?.type ?? 'нет API'}; контексты: ${describeContexts()}` } catch { return 'неизвестно' } }
export const chatLogLines = () => lines.slice()
const soundLines = () => {
  const { сводка, запросы } = getSoundLog()
  return ['', 'ЗВУКИ ИНТЕРФЕЙСА (последние запросы):', JSON.stringify(сводка), ...запросы.slice(-60).map(r => JSON.stringify(r))]
}
/** Звуки интерфейса в журнал: что зазвучало (каким путём и через сколько) и что заглушено воротами. Возвращает отписку */
export function startSoundLog(subs = { played: onSoundPlayed, dropped: onSoundDropped, state: soundCtxState }) {
  const late = ms => (ms == null ? '' : ` через ${ms} мс`)
  const offPlayed = subs.played((name, d, info) => clog('sound', `зазвучал ${name}${d ? ` (${d.toFixed(2)} с)` : ''}${info ? `, путь ${info.путь}${info.копия == null ? '' : info.копия === 1 ? ' (копия в памяти)' : ` (усиленная копия ×${info.копия})`}${late(info.задержка)}` : ''}, ctx ${subs.state()}`))
  const offDropped = subs.dropped((name, info) => clog('sound', `${name} заглушён: опоздал или уже не нужен${info.задержка == null ? '' : `, ${info.задержка} мс от запроса`} (путь ${info.путь}, причина: ${info.причина})`))
  return () => { offPlayed(); offDropped() }
}
/** Файл для отправки: { name, text } */
export function chatJournal(at = new Date()) {
  const stamp = at.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return { name: `pithy-chat-${stamp}.txt`, text: `ЖУРНАЛ ЧАТА ФИНАЛА\n${dialogHeader(at)}${lines.join('\n')}\n${soundLines().join('\n')}\n` }
}
