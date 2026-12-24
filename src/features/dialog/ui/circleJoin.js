import { useEffect, useState } from 'react'
import { clog } from './chatLog.js'
import { sceneAudioCache } from '../../scene/v2/sceneAudioCache.js'
import { levelsOf, setVoiceEnv, dropVoiceEnv } from '../../../shared/lib/voiceEnv.js'

// ПЕРЕХОДНОЕ: кружок озвучивается одним файлом изначально (circleText.js); склейка нужна только пока в карте лежат старые файлы отдельных реплик.
// Кружок Пита играет ОДНИМ файлом (владелец 2026-12-24: «нестабильный способ подсчёта в кружке… устранить первопричины»). Первопричина бед кольца — несколько
// файлов подряд на одном <audio>: между ними непредсказуемые стыки (0,15–0,8 с на iPhone), смена src, занятый главный поток. Здесь реплики кружка заранее
// склеиваются: файлы (blob прогрева / кэш сцен / ссылка) декодируются OfflineAudioContext — тем же способом, что огибающая рта в voiceEnv.js (аудиосессию не трогает,
// жеста не требует; обычный AudioContext не создаётся), приводятся к одной частоте и моно самим декодером, складываются подряд с паузой JOIN_GAP_MS и кодируются
// в WAV 16 бит → blob. Кружок получает одну реплику: адрес-ключ (адрес первой реплики + #join-…: схема сцены требует адрес проекта; сам файл отдаёт joinSrcOf),
// точная длина по числу сэмплов, тайминги слов всех реплик со сдвигом, огибающая громкости для рта считается тут же по готовым сэмплам.
// Не вышло (нет OfflineAudioContext, файл не скачался / не декодировался) — кружок играет по отдельным файлам, как раньше. Итог — строка circ журнала чата.
export const JOIN_GAP_MS = 180
export const JOIN_RATES = [24000, 22050] // речь: 24 кГц хватает (10 с ≈ 0,5 МБ); 22 050 — если браузер не даёт 24 000 (на ней же считается огибающая рта)
const MAX_WORDS = 80 // предел схемы сцены (sceneVoice.js MAX_WORD_TIMINGS)

/** Ключ склейки — он же audioUrl единственной реплики; null — клеить нечего (одна реплика или не у всех есть файл) */
export function joinKeyOf(lines) {
  if (!(lines?.length > 1) || !lines.every(l => l?.audio)) return null
  let h = 0
  for (const ch of lines.map(l => l.audio).join('|')) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `${String(lines[0].audio).split('#')[0]}#join-${lines.length}-${h.toString(36)}`
}

/** Сэмплы реплик (Float32Array, одна частота) → { pcm, offsets (с начала склейки, с), lengths (с), durationMs } — подряд, между репликами тишина gapMs */
export function joinPcm(parts, rate, gapMs = JOIN_GAP_MS) {
  const gap = Math.round(rate * gapMs / 1000)
  const pcm = new Float32Array(parts.reduce((n, p) => n + p.length, 0) + gap * Math.max(0, parts.length - 1))
  const offsets = [], lengths = []
  let at = 0
  for (const p of parts) { pcm.set(p, at); offsets.push(at / rate); lengths.push(p.length / rate); at += p.length + gap }
  return { pcm, offsets, lengths, durationMs: Math.round(pcm.length / rate * 1000) }
}

/** Моно-сэмплы −1…1 → WAV 16 бит (ArrayBuffer) */
export function encodeWav(pcm, rate) {
  const { buf, fill } = wavWriter(pcm, rate)
  fill(0, pcm.length)
  return buf
}
function wavWriter(pcm, rate) {
  const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  const out = new Int16Array(buf, 44)
  return { buf, fill(from, to) { for (let i = from; i < to; i++) { const s = pcm[i]; out[i] = s >= 1 ? 32767 : s <= -1 ? -32768 : Math.round(s * 32767) } } }
}
const CHUNK = 48000 // 2 с звука за один заход: кодирование не держит главный поток дольше нескольких миллисекунд (слабый телефон — CPU 4×)

/** Единственная реплика склеенного кружка: текст подряд, адрес-ключ, точная длина, слова всех реплик со сдвигом на начало реплики в склейке */
export function joinedLine(lines, { offsets, lengths, durationMs }, key) {
  const words = []
  lines.forEach((l, i) => {
    for (const w of (l.words?.length ? l.words : l.mouth ?? [])) {
      const start = Math.min(w.start, lengths[i]) + offsets[i], end = Math.min(w.end, lengths[i]) + offsets[i]
      if (words.length < MAX_WORDS && end >= start && start >= (words.at(-1)?.start ?? 0)) words.push({ ...w, start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000 })
    }
  })
  return { text: lines.map(l => String(l.text ?? '').trim()).join(' '), audio: key, duration: durationMs / 1000, ...(words.length ? { words } : {}) }
}

const mono = a => { // AudioBuffer → Float32Array (стерео — среднее каналов)
  if (a.numberOfChannels < 2) return a.getChannelData(0)
  const out = new Float32Array(a.length)
  for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / a.numberOfChannels }
  return out
}
// Старый Safari: decodeAudioData только с колбэками; обещание и колбэки вместе — что сработает первым
const decodeWith = (Ctx, rate, buf) => new Promise((ok, no) => { const p = new Ctx(1, 1, rate).decodeAudioData(buf, ok, no); p?.then?.(ok, no) })
async function decodeAll(Ctx, bufs) {
  let err = null
  for (const rate of JOIN_RATES) {
    try { const out = []; for (const b of bufs) out.push(mono(await decodeWith(Ctx, rate, b.slice(0)))); return { rate, parts: out } } catch (e) { err = e }
  }
  throw err ?? new Error('декодирование')
}

const jobs = new Map() // ключ → { promise, result: { key, src, line, bytes, durationMs } | null }
/** Файл склейки по адресу-ключу (для audioSrcOf кружка); не склейка / не готова — null */
export const joinSrcOf = url => jobs.get(url)?.result?.src ?? null
export const circleJoinOf = key => (key ? jobs.get(key)?.result ?? null : null)

/** Склеить реплики кружка заранее (повторный вызов с теми же файлами — тот же результат). → Promise<{ key, src, line, … } | null> */
export function prepareCircleJoin(lines, srcOf = null, {
  Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext, cache = sceneAudioCache, load = u => fetch(u).then(r => { if (!r.ok) throw new Error(`файл ${r.status}`); return r.arrayBuffer() }),
  makeUrl = b => URL.createObjectURL(b), log = clog, now = () => performance.now(), rest = () => new Promise(r => setTimeout(r, 0)),
} = {}) {
  const key = joinKeyOf(lines)
  if (!key) return Promise.resolve(null)
  const had = jobs.get(key)
  if (had) return had.promise
  const job = { result: null, promise: null }
  const t0 = now()
  job.promise = (async () => {
    try {
      if (!Ctx) throw new Error('нет OfflineAudioContext')
      const bufs = await Promise.all(lines.map(l => load(srcOf?.(l.audio) ?? cache.resolve(l.audio) ?? l.audio)))
      const { rate, parts } = await decodeAll(Ctx, bufs)
      // Сборка идёт кусками с передышками: главный поток не занят дольше нескольких миллисекунд подряд (worst — самый длинный кусок)
      let work = 0, worst = 0, t = now()
      const lap = async () => { const d = now() - t; work += d; worst = Math.max(worst, d); await rest(); t = now() }
      const joined = joinPcm(parts, rate)
      await lap()
      const w = wavWriter(joined.pcm, rate), wav = w.buf
      for (let i = 0; i < joined.pcm.length; i += CHUNK) { w.fill(i, Math.min(joined.pcm.length, i + CHUNK)); await lap() }
      const env = levelsOf(joined.pcm, rate)
      await lap()
      const src = makeUrl(new Blob([wav], { type: 'audio/wav' }))
      if (jobs.get(key) !== job) { URL.revokeObjectURL?.(src); return null } // чат закрыли, пока клеили
      setVoiceEnv([key, src], env)
      job.result = { key, src, line: joinedLine(lines, joined, key), bytes: wav.byteLength, durationMs: joined.durationMs, rate }
      log('circ', `склейка: ${lines.length} реплик → один файл, длина ${joined.durationMs} мс, размер ${Math.round(wav.byteLength / 1024)} КБ, заняло ${Math.round(now() - t0)} мс (сборка и WAV ${Math.round(work)} мс работы, самый длинный кусок ${Math.round(worst)} мс), частота ${rate} Гц, начала реплик [${joined.offsets.map(o => Math.round(o * 1000)).join(', ')}] мс`)
      return job.result
    } catch (e) {
      log('circ', `склейка не удалась: ${e?.message ?? e?.name ?? e} → играем по отдельным файлам`)
      return null
    }
  })()
  jobs.set(key, job)
  return job.promise
}

/** Уход из чата финала: файлы склеек и их огибающие освобождаются */
export function releaseCircleJoins() {
  for (const [key, j] of jobs) if (j.result) { try { URL.revokeObjectURL(j.result.src) } catch { /* нет URL */ } dropVoiceEnv([key, j.result.src]) }
  jobs.clear()
}

/** Реплики кружка одним файлом: [реплика] когда склейка готова, иначе null (играем lines как есть) */
export function useCircleJoin(lines, srcOf = null) {
  const key = joinKeyOf(lines)
  const [, bump] = useState(0)
  useEffect(() => {
    if (!key) return undefined
    let live = true
    prepareCircleJoin(lines, srcOf).then(() => { if (live) bump(n => n + 1) })
    return () => { live = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- по составу файлов, а не по ссылкам на реплики
  return circleJoinOf(key)?.line ?? null
}
