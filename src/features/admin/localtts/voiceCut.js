// Кусок записи для образца голоса («Озвучка ПК» → «Обучение»): длина берётся из самого файла, а не из жёсткого потолка. Чистые функции.
export const MIN_CUT = 3 // меньше сервер не примет
export const LONG_CUT = 30 // длиннее — предупреждаем: каждая реплика озвучивается дольше и просит больше видеопамяти

/** Длительность аудиофайла в секундах (по метаданным, файл целиком не читается); не узнали — null */
export function audioDuration(url, make = () => new Audio()) {
  return new Promise(done => {
    const a = make()
    const end = v => { a.onloadedmetadata = a.onerror = null; done(v) }
    a.preload = 'metadata'
    a.onloadedmetadata = () => end(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : null)
    a.onerror = () => end(null)
    a.src = url
  })
}

/** Привести «с секунды» и «длину» к файлу: total — длительность записи (null — неизвестна, тогда только нижние границы) */
export function fitCut(start, seconds, total = null) {
  const s = Math.max(0, Number(start) || 0)
  if (total == null) return { start: s, seconds: Math.max(MIN_CUT, Number(seconds) || MIN_CUT) }
  const from = Math.min(s, Math.max(0, total - MIN_CUT))
  const left = Math.max(MIN_CUT, total - from)
  return { start: Math.round(from * 10) / 10, seconds: Math.round(Math.min(Math.max(MIN_CUT, Number(seconds) || left), left) * 10) / 10 }
}

export const clock = sec => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
