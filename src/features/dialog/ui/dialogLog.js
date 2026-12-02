// Свой журнал финала-диалога (владелец, 2026-12-01: «логирование только для этого, отдельно кнопка в GitHub, с нужными данными на будущее»).
// Копится в памяти (кольцо на MAX строк), уходит в GitHub файлом `pithy-dialog-<время>.txt` через общую отправку (SendLogButton → logUpload.sendLogs,
// журнал игры подменён этим файлом). В шапке — всё, что нужно для разбора с телефона: версия, устройство, экран, режим «домашнего экрана», тип устройства.
// Что пишем: старт, каждая реплика Мии/Пита, каждый ответ ученика с решением режиссёра, жизнь микрофона (фазы, движок, ошибка, время от тапа до итога),
// подсказки и огоньки, закрытие (и что лежит поверх кнопки «Закрыть», если нажатие не сработало). Звука и чужих данных нет. Чистый модуль без React.
import { APP_VERSION } from '../../../shared/lib/version.js'
import { isWeakDevice } from '../../../shared/lib/deviceTier.js'

export const MAX_LINES = 1500
let lines = []
let t0 = Date.now()
let meta = {}

const pad = (n, w) => String(n).padStart(w, ' ')

/** Начать новый журнал (новый заход в диалог): meta — что попадёт в шапку (id диалога, seed…) */
export function dlogReset(info = {}) {
  lines = []
  t0 = Date.now()
  meta = info
  dlog('start', info)
}

/** Строка журнала: kind — короткая метка (say, you, mic, help, ui…), data — строка или JSON-совместимое значение */
export function dlog(kind, data = null) {
  let text = ''
  try { text = data == null ? '' : typeof data === 'string' ? data : JSON.stringify(data) } catch { text = String(data) }
  lines.push(`${pad(Date.now() - t0, 7)} ms  ${String(kind).padEnd(5)} ${text}`)
  if (lines.length > MAX_LINES) lines.shift()
}

/** Шапка: окружение устройства (в тестах без браузера — только версия) */
export function dialogHeader(now = new Date()) {
  const nav = typeof navigator !== 'undefined' ? navigator : null
  const win = typeof window !== 'undefined' ? window : null
  const standalone = !!(nav?.standalone || win?.matchMedia?.('(display-mode: standalone)')?.matches)
  return [
    `Pithy — журнал финала-диалога, v${APP_VERSION}`,
    `время: ${now.toISOString()}`,
    `диалог: ${JSON.stringify(meta)}`,
    `устройство: ${nav?.userAgent ?? '—'}`,
    `экран: ${win ? `${win.innerWidth}×${win.innerHeight} @${win.devicePixelRatio ?? 1}` : '—'}, режим приложения: ${standalone ? 'домашний экран (PWA)' : 'вкладка браузера'}`,
    `слабое устройство (lite): ${isWeakDevice() ? 'да' : 'нет'}, язык: ${nav?.language ?? '—'}`,
    `распознавание: SpeechRecognition ${win && (win.SpeechRecognition || win.webkitSpeechRecognition) ? 'есть' : 'нет'}, getUserMedia ${nav?.mediaDevices?.getUserMedia ? 'есть' : 'нет'}`,
    '',
  ].join('\n')
}

/** Файл для отправки: { name, text } (формат «журнала» logUpload.collectLogs) */
export function dialogJournal(at = new Date()) {
  const stamp = at.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return { name: `pithy-dialog-${stamp}.txt`, text: `${dialogHeader(at)}${lines.join('\n')}\n` }
}

export const dialogLogLines = () => lines.slice()
