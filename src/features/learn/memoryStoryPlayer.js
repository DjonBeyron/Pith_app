import { defaultTotalMs, lineSchedule, paceMs } from './memoryStoryTiming.js'

// Ход рассказа Пита без React и без DOM (чтобы проверять в консоли с фейковыми таймерами):
// сам запускает озвучку (если есть адрес) и по расписанию сообщает, какая строка сейчас.
//   onLine(i) — строка i вышла на экран;  onEnd() — рассказ закончен (последняя строка отыграла, звук кончился или «Дальше»).
// С озвучкой строки делят её длительность (loadedmetadata → duration); не загрузилась или play() отказал —
// тихо переходим на таймеры без звука. Возвращает { stop, skip, next }: stop снимает звук и таймеры без onEnd
// Для рассказа-знакомства (необязательное, обычный рассказ их не передаёт):
//   totalMs — своя длительность без озвучки (вместо 12–22 с);
//   voiced  — сколько первых строк покрывает файл озвучки: остальные идут после него текстом, в темпе чтения;
//   next()  — «Дальше» по одной строке: следующая строка сразу, дальше — текстом (звук снимается); на последней — конец
export function startStory({ lines, audioUrl, onLine, onEnd, createAudio = url => new Audio(url), totalMs = null, voiced = lines.length }) {
  let timers = []
  let audio = null
  let ended = false
  let cur = 0
  const show = i => { cur = i; onLine(i) }
  const tail = voiced < lines.length

  const clearTimers = () => { timers.forEach(clearTimeout); timers = [] }
  const dropAudio = () => {
    if (!audio) return
    try { audio.pause() } catch { /* уже остановлен */ }
    audio.onloadedmetadata = audio.onerror = audio.onended = null
    audio = null
  }
  function finish() {
    if (ended) return
    ended = true
    clearTimers()
    onEnd()
  }
  // from — с какой строки; head — сколько строк (от from) делят ms, остальные идут следом в темпе чтения
  function run(ms, from = 0, head = lines.length - from) {
    clearTimers()
    const a = lines.slice(from, from + head), b = lines.slice(from + head)
    const sched = [...lineSchedule(a, ms), ...lineSchedule(b, paceMs(b)).map(s => ({ at: s.at + ms, dur: s.dur }))]
    sched.forEach((s, i) => { timers.push(setTimeout(() => show(from + i), s.at)) })
    const last = sched[sched.length - 1]
    timers.push(setTimeout(finish, last.at + last.dur))
  }
  const quiet = () => totalMs ?? defaultTotalMs(lines)
  // Звук недоступен: гасим его и идём по таймерам с начала (случается сразу при открытии, до первой смены строки)
  function silent() {
    if (ended) return
    dropAudio()
    run(quiet())
  }

  if (!lines.length) { finish(); return { stop() {}, skip() {}, next() {} } }

  if (audioUrl) {
    try {
      audio = createAudio(audioUrl)
      audio.onloadedmetadata = () => {
        const d = audio && audio.duration
        if (Number.isFinite(d) && d > 0) run(d * 1000, 0, Math.min(voiced, lines.length))
        else silent()
      }
      audio.onerror = silent
      audio.onended = () => { if (!tail) finish() }
      const p = audio.play()
      if (p && typeof p.catch === 'function') p.catch(silent)
      // Метаданные не пришли (плохая сеть) — через 3 с идём без звука
      timers.push(setTimeout(() => { if (audio && !(audio.duration > 0)) silent() }, 3000))
    } catch { silent() }
  } else {
    run(quiet())
  }

  return {
    stop() { ended = true; clearTimers(); dropAudio() },
    skip() { if (ended) return; dropAudio(); onLine(lines.length - 1); finish() },
    next() {
      if (ended) return
      dropAudio()
      if (cur >= lines.length - 1) { finish(); return }
      const rest = lines.slice(cur + 1)
      run(paceMs(rest), cur + 1)
    },
  }
}
