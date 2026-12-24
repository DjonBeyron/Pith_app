import { clog } from './chatLog.js'
import { subscribeSceneTrace, sceneTraceLines, sceneTraceEnabled, setSceneTraceEnabled } from '../../scene/v2/sceneTrace.js'
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'

// Кружок Пита в журнале чата (владелец 2026-12-24: «прогресс кружка как будто останавливается», «перед кружком тишина, особенно перед последним»).
// Своей трассы у кружка заводить не нужно — её уже пишет сама сцена (scene/v2/sceneTrace.js: тап и раскрытие, «кружок дорос», команда режиссёру, откуда файл реплики
// — blob прогрева / кэш / по ссылке, play() вызван, «зазвучал через N мс», буферизация, ended, шаги кольца и «стояло у цели N мс»). Здесь она переносится в журнал чата
// строками `circ`, с временем ОТ ТАПА по кружку (+N), только пока кружок играет (от тапа до полутора секунд после конца): трасса кафе и репетиции в журнал не попадает.
// Плюс раз в секунду — снимок: где кольцо НА ЭКРАНЕ (доля 0…1, по фактическому повороту дуг, а не по расчёту) и где часы файла (t / dur, paused, readyState, blob или сеть).
// «стоит» — кольцо за секунду не сдвинулось, хотя сцена играет. Тишина перед звуком = строка «зазвучал через N мс» и её +N от тапа.
// circleInfo — строка при появлении кружка: что известно о файлах заранее (прогрет ли, длина, тишина в начале файла до первого слова и в хвосте после последнего).
const SAMPLE_MS = 1000
const TAIL_MS = 1500 // после конца сцены окно ещё открыто: доезд кольца, авто-сворачивание
const MAX_OPEN_MS = 120000 // кружок бросили на паузе — снимки не идут вечно
const r3 = v => Math.round(v * 1000) / 1000
const short = (t, n = 28) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s }

/** Что известно о репликах кружка до тапа: файл (blob прогрева / сеть / нет), длина, тишина в файле до первого слова и после последнего (с) */
export function circleInfo(id, lines, srcOf = null) {
  return {
    кружок: id,
    реплики: lines.map(l => {
      const w = l.words?.length ? l.words : l.mouth ?? []
      const end = w.length ? w[w.length - 1].end : null
      return { текст: short(l.text), файл: !l.audio ? 'нет' : srcOf?.(l.audio) ? 'blob' : 'сеть', длит: l.duration ?? null, доСлова: w.length ? r3(w[0].start) : null, хвост: end != null && l.duration ? r3(l.duration - end) : null }
    }),
  }
}

// Угол поворота дуги из её фактического стиля (анимация WAAPI идёт мимо style — читаем вычисленный transform)
function arcDeg(el, css) {
  const m = /matrix\(([^)]+)\)/.exec(String(css(el)?.transform ?? ''))
  if (!m) return 0
  const [a, b] = m[1].split(',').map(Number)
  const d = Math.atan2(b, a) * 180 / Math.PI
  return d < -0.01 ? d + 360 : Math.max(0, d)
}

/** Доля кольца кружка, как она нарисована сейчас (0…1); нет дуг — null */
export function ringValueOf(ring, css = el => getComputedStyle(el)) {
  const r = ring?.querySelector?.('[data-arc="r"]'), l = ring?.querySelector?.('[data-arc="l"]')
  if (!r || !l) return null
  return r3(Math.min(1, (arcDeg(r, css) + arcDeg(l, css)) / 360))
}

/** Снимок играющего кружка: кольцо на экране + часы файла; кружка нет — null */
export function circleSample(doc = globalThis.document, audio = getSceneAudioElement()) {
  const wrap = doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-status="playing"]') ?? doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-expanded]')
  if (!wrap) return null
  const n = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null)
  const src = String(audio?.src ?? '')
  const ring = wrap.querySelector('.playerSceneRing')
  const snd = ring?.dataset?.sound // положение звука на шкале прохода (кольцо по часам звука пишет его при сверке) — рядом с p видно расхождение
  return { p: ringValueOf(ring), ...(snd != null ? { звук: Number(snd) } : {}), статус: wrap.dataset?.status ?? '?', t: n(audio?.currentTime), dur: n(audio?.duration), paused: audio ? audio.paused !== false : null, rs: audio?.readyState ?? null, src: src.startsWith('blob:') ? 'blob' : src.startsWith('data:') ? 'тишина' : src ? 'сеть' : '—' }
}

/** Включить перенос трассы кружка в журнал чата; возвращает stop(). deps — для тестов */
export function startCircleLog({ log = clog, subscribe = subscribeSceneTrace, lastLine = () => sceneTraceLines().at(-1), sample = circleSample, timers = globalThis, now = () => performance.now() } = {}) {
  const wasOn = sceneTraceEnabled()
  if (!wasOn) setSceneTraceEnabled(true) // трассу сцен могли выключить в шестерёнке урока — на время чата она нужна журналу
  let open = false, tapAt = 0, tick = null, closer = null, prevP = null
  const since = () => `+${Math.round(now() - tapAt)}`
  const close = () => { open = false; prevP = null; timers.clearInterval(tick); tick = null; timers.clearTimeout(closer); closer = null }
  const snap = () => {
    if (now() - tapAt > MAX_OPEN_MS) { close(); return }
    const s = sample()
    if (!s) return
    const stuck = s.статус === 'playing' && s.p != null && prevP != null && s.p < 0.99 && Math.abs(s.p - prevP) < 0.002
    prevP = s.p
    log('circ', `${since()} снимок ${JSON.stringify(stuck ? { ...s, стоит: true } : s)}`)
  }
  const off = subscribe(() => {
    const line = String(lastLine() ?? '').replace(/^\[[\d.]+\]\s*/, '')
    if (/^#\d+ тап \(.*→ раскрыть/.test(line)) { close(); open = true; tapAt = now(); tick = timers.setInterval(snap, SAMPLE_MS) }
    if (!open) return
    log('circ', `${since()} ${line}`)
    if (line.includes('onDone(played)') && !closer) closer = timers.setTimeout(close, TAIL_MS)
  })
  return () => { off(); close(); if (!wasOn) setSceneTraceEnabled(false) }
}
