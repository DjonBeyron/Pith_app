// «Элемент <audio>» поверх буферов игры «Встряхни память»: движок сцен (audioLine.js) и подсказки Пита (pitAudio.js) умеют играть только через <audio>, а игра играет
// голоса буферами Web Audio (gameBufferPlay.playGameBuffer → цепочка громкости audioLoudness.outputOf, нормализация normalizeBuffer) и на время речи открывает «окно речи»
// (gameMicHold: дорожка микрофона выключена, динамик в неё не попадает). Этот объект повторяет ту часть HTMLAudioElement, которой пользуются сцена и Пит
// (src, play, pause, currentTime, duration, paused, playbackRate, события playing / ended / timeupdate / error), а звук отдаёт игре. Замедленная речь (темп Мии не 1×) — тот же
// путь: буфер заранее растянут во времени без смены тона (voiceStretch.js, slowVoiceBuffer), часы «элемента» идут в секундах исходного файла. Кто берёт этот объект, решает dialogSound.prepare.
// Буферы: loadVoiceBuffer(src) — файл (blob прогрева) → AudioBuffer с нормализацией громкости, один раз на адрес; dropVoiceBuffers() — сцена закрыта.
import { playGameBuffer, stopGameBuffers } from '../../../shared/lib/gameBufferPlay.js'
import { peekGameCtx, webAudioOn } from '../../../shared/lib/gameAudioCtx.js'
import { gameMicHold } from '../../../shared/lib/gameMicHold.js'
import { normalizeBuffer, CLEAN } from '../../../shared/lib/audioLoudness.js'
import { stretchBuffer } from './voiceStretch.js'
import { decodeBytes, MAX_BUFFER_S } from '../../player/modules/rotate-phone/wordLaneFetch.js'

let clean = true // голоса без обработки игры (срез низов, сжатие): ставит dialogSound по выключателю ⚙; действует на буферы, декодированные после
export const setVoiceClean = on => { clean = !!on }
export const voiceClean = () => clean
const ready = new Map()   // адрес → AudioBuffer
const loading = new Map() // адрес → промис

export function loadVoiceBuffer(src, { bytes = s => fetch(s).then(r => r.arrayBuffer()), decode = decodeBytes, on = webAudioOn } = {}) {
  if (!src || !on()) return Promise.resolve(null)
  if (ready.has(src)) return Promise.resolve(ready.get(src))
  if (!loading.has(src)) {
    loading.set(src, Promise.resolve(src).then(bytes).then(decode).then(a => (a && a.duration <= MAX_BUFFER_S ? (normalizeBuffer(a, 'финал', clean ? { p: CLEAN } : {}), a) : null)).catch(() => null)
      .then(a => { loading.delete(src); if (a) ready.set(src, a); return a }))
  }
  return loading.get(src)
}
export const voiceBuffer = src => ready.get(src) ?? null
const slow = new Map()    // «темп|адрес» → растянутый AudioBuffer (или null — растянуть не вышло)
/** Буфер реплики в темпе rate с той же высотой голоса; считается один раз (десятки мс), когда исходный уже декодирован; нет исходного / не вышло → null */
export function slowVoiceBuffer(src, rate, { ctx = peekGameCtx(), stretch = stretchBuffer } = {}) {
  const base = ready.get(src), key = `${rate}|${src}`
  if (!base) return null
  if (!slow.has(key)) { let b = null; try { b = stretch(base, rate, ctx) } catch { b = null } slow.set(key, b) }
  return slow.get(key)
}
export function dropVoiceBuffers() { ready.clear(); loading.clear(); slow.clear() }

// На сколько часы «элемента» отстают от времени буфера, чтобы рот и печать шли по тому, что уже СЛЫШНО: цепочка громкости игры (замер на стенде: ≈ 20 мс) +
// задержка вывода устройства (outputLatency; Safari её не сообщает — берём типичные 40 мс динамика телефона) + ручной сдвиг админа (⚙ сцены, мс; «+» — рот позже).
export const CHAIN_S = 0.02, OUT_DEFAULT_S = 0.04, SHIFT_KEY = 'pithy_dlg_mouth_shift_v1'
let shiftMs = null
export const mouthShift = () => { if (shiftMs == null) { try { shiftMs = Number(globalThis.localStorage?.getItem(SHIFT_KEY)) || 0 } catch { shiftMs = 0 } } return shiftMs }
export function setMouthShift(ms) { shiftMs = Math.max(-300, Math.min(300, Math.round(ms) || 0)); try { globalThis.localStorage?.setItem(SHIFT_KEY, String(shiftMs)) } catch { /* нет хранилища */ } return shiftMs }
export function voiceLag(ctx, shift = mouthShift()) {
  const out = Number.isFinite(ctx?.outputLatency) && ctx.outputLatency > 0 ? ctx.outputLatency : OUT_DEFAULT_S
  return Math.max(0, Math.min(0.6, CHAIN_S + out + (Number.isFinite(ctx?.baseLatency) ? ctx.baseLatency : 0) + shift / 1000))
}

const fail = (name, msg) => Object.assign(new Error(msg), { name })

// «Начало реплик Мии будто подрезано» (владелец 2026-12-10): окно речи выключает дорожку микрофона (gameMicHold, режим по умолчанию) в тот же миг, когда стартует буфер, —
// телефон на это перестраивает звуковой тракт (захват остановлен), и первые доли секунды голоса не слышны. У слов игры в начале файла тишина, у реплик ElevenLabs речь идёт с нуля.
// Поэтому, если окно речи ТОЛЬКО ЧТО выключило дорожку, буфер стартует через HOLD_LEAD_MS (окно длиннее на столько же); дорожка уже была выключена или микрофона нет — без задержки.
export const HOLD_LEAD_MS = 250
// Журнал владельца 2026-12-21 (mic flow: 2945): после реплики Мии запись уже «шла», а звук с микрофона появился почти через 3 с — первое «Hi» пропадало. Телефону нужно время вернуть захват после
// выключенной дорожки, поэтому окно речи кончается на HOLD_EARLY_MS раньше реплики: к её концу микрофон уже слышит (распознавание стартует только после реплики, хвост Мии в ответ не попадёт).
export const HOLD_EARLY_MS = 700, HOLD_MIN_MS = 200
// Владелец 2026-12-21 («проблема с Hi не решена»; журнал v3.3.571 — mic flow 2176: звук с микрофона пошёл через 2,2 с после старта записи, и только на ПЕРВОМ ходу): самая первая реплика после запуска звука
// идёт без окна речи — дорожка микрофона не выключается, захват прогревается вхолостую (voskCapture.warmKeptCapture, dialogSound.begin), и к концу реплики микрофон уже слышит. Распознавание стартует после реплики.
export const FIRST_FREE = 1
// Реплика-подводка репетиции («попробуй сказать» → фраза; владелец 2026-12-21: «между ними нужен минимальный тайминг»): holdThrough = true перед play() — окно речи не кончается раньше реплики и
// закрывается через CHAIN_MS после её обрыва: следующая фраза застаёт дорожку микрофона уже выключенной и стартует сразу, без HOLD_LEAD_MS.
export const CHAIN_MS = 150
// Срез остался и после этого (владелец 2026-12-10: «причина другая»). Вторая страховка — «разгон» вывода: если до реплики была тишина дольше COLD_MS, сначала PRE_MS идёт едва слышный шум
// (−66 dBFS, той же цепочкой), и только за ним голос: что бы ни «съедало» первые доли секунды звука после тишины (усилитель динамика, перестройка тракта телефона, Bluetooth) — съедает шум, а не слово.
// Реплики подряд (репетиция, Мия отвечает двумя фразами) идут без разгона.
export const PRE_MS = 350, COLD_MS = 1200
let noise = null
function quietNoise(ms, ctx = peekGameCtx()) {
  if (!ctx?.createBuffer) return
  if (!noise || noise.sampleRate !== ctx.sampleRate) { noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.6), ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.0005 }
  const s = ctx.createBufferSource(); s.buffer = noise; s.connect(ctx.destination); s.start(ctx.currentTime); s.stop(ctx.currentTime + Math.min(0.6, ms / 1000))
}

export function createBufferAudio({ bufferOf = voiceBuffer, slowOf = slowVoiceBuffer, play = playGameBuffer, stop = stopGameBuffers, ctxTime = () => peekGameCtx()?.currentTime ?? 0, latency = () => voiceLag(peekGameCtx()), hold = gameMicHold, setTick = setInterval, clearTick = clearInterval, leadMs = HOLD_LEAD_MS, preMs = PRE_MS, coldMs = COLD_MS, pre = quietNoise, nowMs = () => performance.now(), setLater = setTimeout, clearLater = clearTimeout, freeFirst = 0 } = {}) {
  let freeLeft = freeFirst // столько первых реплик идут БЕЗ окна речи (см. FIRST_FREE)
  const et = new EventTarget()
  let src = '', buf = null, rate = 1, k = 1,  token = 0, playing = false, t0 = 0, pos = 0, muted = false, tick = 0, release = null, error = null, later = 0, drop = null, quietAt = -Infinity, through = false // quietAt — когда кончился прошлый звук (от него считается «тишина дольше COLD_MS»); // later / drop — отложенный старт и отказ его обещанию
  const fire = name => et.dispatchEvent(new Event(name))
  const at = () => Math.min(buf?.duration ?? 0, Math.max(0, ctxTime() - t0 - latency()) * k) // k — темп идущей реплики: часы в секундах исходного файла (рот и печать по ним) // минус задержка вывода (колонка, наушники по Bluetooth): рот и печать идут по тому, что уже СЛЫШНО
  const halt = () => { clearTick(tick); tick = 0; if (drop) { clearLater(later); later = 0; const d = drop; drop = null; d() } { const r = release; release = null; if (r) { if (through) setLater(() => { try { r() } catch { /* окно уже закрыто */ } }, CHAIN_MS); else { try { r() } catch { /* окно уже закрыто */ } } } } if (playing) { pos = at(); playing = false; quietAt = nowMs() } }
  const a = {
    addEventListener: (...x) => et.addEventListener(...x), removeEventListener: (...x) => et.removeEventListener(...x),
    setAttribute() {}, hasAttribute: () => false, load() {}, remove() {}, style: {},
    preservesPitch: true, webkitPreservesPitch: true, holdThrough: false, defaultPlaybackRate: 1, seeking: false, readyState: 4, isBufferAudio: true,
    get src() { return src }, set src(v) { const s = String(v ?? ''); if (s !== src) { a.pause(); src = s; buf = null; pos = 0; error = null; rate = 1 } },
    get muted() { return muted }, set muted(v) { muted = !!v },
    get playbackRate() { return rate }, set playbackRate(v) { const r = Number(v); if (r > 0 && Number.isFinite(r)) rate = r }, // действует со следующего play(); смена адреса сбрасывает в 1×, как у настоящего <audio>
    get paused() { return !playing }, get error() { return error },
    get duration() { const b = buf ?? bufferOf(src); return b ? b.duration : NaN },
    get currentTime() { return playing ? at() : pos }, set currentTime(v) { if (!playing) pos = Number(v) || 0 },
    pause() { token += 1; const was = playing; halt(); if (was) { try { stop() } catch { /* уже стоит */ } } },
    play() {
      a.pause()
      const my = token
      buf = bufferOf(src)
      if (!buf) { error = { code: 4 }; fire('error'); return Promise.reject(fail('NotSupportedError', 'нет буфера озвучки')) }
      const out = rate !== 1 ? slowOf(src, rate) ?? buf : buf // растянуть не вышло — звучит обычным темпом
      k = out === buf ? 1 : rate
      const ms = Math.round(out.duration * 1000)
      let lead = 0
      const free = freeLeft > 0; if (free) freeLeft -= 1
      through = !!a.holdThrough; a.holdThrough = false
      try { // окно речи — ДО старта звука, как в игре; оно только что выключило дорожку микрофона — звук чуть позже (HOLD_LEAD_MS)
        if (free) throw new Error('первая реплика — без окна речи')
        const can = leadMs > 0 && typeof hold?.active === 'function' && !hold.active()
        const cold = preMs > 0 && nowMs() - quietAt > coldMs ? preMs : 0
        release = hold?.holdFor?.(through ? ms + Math.max(can ? leadMs : 0, cold) + CHAIN_MS : Math.max(HOLD_MIN_MS, ms + Math.max(can ? leadMs : 0, cold) - HOLD_EARLY_MS)) ?? null // дорожка микрофона включается чуть раньше конца реплики
        lead = Math.max(can && hold.active() ? leadMs : 0, cold)
        if (cold) { try { pre(lead) } catch { /* шума нет — голос всё равно пойдёт */ } }
      } catch { release = null }
      return new Promise((res, rej) => {
        const start = () => {
          const ok = play(out, {
            rate: 1, gain: muted ? 0 : 1, clean,
            onStart: () => { if (my !== token) return; t0 = ctxTime(); playing = true; tick = setTick(() => fire('timeupdate'), 250); fire('playing'); res() },
            onEnd: () => { if (my !== token || !playing) return; halt(); pos = buf.duration; fire('ended') },
            onResult: r => { if (my === token && r?.play !== 'started') { halt(); rej(fail('NotAllowedError', r?.error ?? 'звук игры не запустился')) } },
          })
          if (!ok) { halt(); rej(fail('NotSupportedError', 'нет Web Audio')) }
        }
        if (!lead) { start(); return }
        drop = () => rej(fail('AbortError', 'реплику оборвали до старта')) // pause() / новая реплика во время ожидания — как у настоящего <audio>
        later = setLater(() => { later = 0; drop = null; if (my === token) start() }, lead)
      })
    },
  }
  return a
}
