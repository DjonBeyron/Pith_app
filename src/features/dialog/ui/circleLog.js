import { clog } from './chatLog.js'
import { subscribeSceneTrace, sceneTraceLines, sceneTraceEnabled, setSceneTraceEnabled } from '../../scene/v2/sceneTrace.js'
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { clockRingProbe } from '../../player/modules/scene/useSceneClockRing.js'

// Кружок Пита в журнале чата (владелец 2026-12-24: «прогресс кружка как будто останавливается», «перед кружком тишина, особенно перед последним»).
// Своей трассы у кружка заводить не нужно — её уже пишет сама сцена (scene/v2/sceneTrace.js: тап и раскрытие, «кружок дорос», команда режиссёру, откуда файл реплики
// — blob прогрева / кэш / по ссылке, play() вызван, «зазвучал через N мс», буферизация, ended, шаги кольца и «стояло у цели N мс»). Здесь она переносится в журнал чата
// строками `circ`, с временем ОТ ТАПА по кружку (+N), только пока кружок играет (от тапа до полутора секунд после конца): трасса кафе и репетиции в журнал не попадает.
// Плюс раз в две секунды — снимок: где кольцо (p — по времени его анимации, «расх» — звук минус кольцо на последней сверке, мс; вычисленный стиль дуг не читается: на iPhone это
// может сбивать анимацию композитора) и где часы файла (t / dur, paused, readyState, blob или сеть).
// «стоит» — кольцо за секунду не сдвинулось, хотя сцена играет. Тишина перед звуком = строка «зазвучал через N мс» и её +N от тапа.
// Рот кружка: в конце реплики сцена сама пишет в трассу строку «рот: …» (scene/v2/mouthDiag.js) — источник и шаг часов звука (как часто меняется currentTime), стояли ли часы
// в начале реплики, на сколько рот досчитывал время между обновлениями часов и сдвиг рта к громкости файла (минус — рот раньше звука); она попадает сюда строкой `circ`, как остальная трасса.
// circleInfo — строка при появлении кружка: что известно о файлах заранее (прогрет ли, длина, тишина в начале файла до первого слова и в хвосте после последнего).
const SAMPLE_MS = 2000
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

/** Снимок играющего кружка: кольцо (по времени анимации) + часы файла; кружка нет — null. Стиль и геометрию узлов не читает */
export function circleSample(doc = globalThis.document, audio = getSceneAudioElement(), ring = clockRingProbe()) {
  const wrap = doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-status="playing"]') ?? doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-expanded]')
  if (!wrap) return null
  const n = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null)
  const src = String(audio?.src ?? '')
  return { p: ring?.p ?? null, ...(ring?.расх != null ? { расх: ring.расх } : {}), статус: wrap.dataset?.status ?? '?', t: n(audio?.currentTime), dur: n(audio?.duration), paused: audio ? audio.paused !== false : null, rs: audio?.readyState ?? null, src: src.startsWith('blob:') ? 'blob' : src.startsWith('data:') ? 'тишина' : src ? 'сеть' : '—' }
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
