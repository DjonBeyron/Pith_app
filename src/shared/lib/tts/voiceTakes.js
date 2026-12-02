// Дубли озвучки и выбор лучшего (решение владельца 2026-12-02). Реплика озвучивается TAKES раз с разными зёрнами (seed: дубли разные, но каждый можно получить снова), каждый дубль проходит автопроверку
// (takeCheck.js), в хранилище уходит только лучший. Расход символов ElevenLabs растёт во столько же раз — число дублей выбирает админ («Голос» → «Озвучка Пита»).
// Пресет Пита «спокойный учитель» (PIT_VOICE): стабильность выше обычной (ровнее интонация между дублями), стиль 0 (без «усиления манеры»), усиление сходства включено. Стабильность — стартовое значение,
// подбирается на слух и хранится в браузере админа. «Обычные» высота голоса и темп диктора (эталон для проверки) копятся из принятых дублей — тоже в браузере админа, отдельно для каждого голоса.
// Разбор звука — OfflineAudioContext (аудиосессию iOS не трогает); нет его (тесты, старый браузер) — дубль принимается без проверки. Всё внешнее подменяется аргументами.
import { checkTake } from './takeCheck.js'

export const TAKES_KEY = 'pithy_tts_takes_v1'
export const TAKES_OPTIONS = [1, 3, 5]
export const DEFAULT_TAKES = 3
export const STABILITY_KEY = 'pithy_tts_pit_stability_v1'
export const STABILITY_OPTIONS = [0.5, 0.6, 0.7, 0.8]
export const DEFAULT_STABILITY = 0.7
export const REF_KEY = 'pithy_tts_ref_v1'
export const REF_KEEP = 40 // сколько последних принятых дублей помнит эталон
const SEED_BASE = 20261202

const read = (key, options, def, store) => { try { const v = Number(store?.getItem(key)); return options.includes(v) ? v : def } catch { return def } }
const write = (key, options, v, store) => { try { if (options.includes(v)) store?.setItem(key, String(v)) } catch { /* выбор живёт до перезагрузки */ } }
export const readTakes = (store = globalThis.localStorage) => read(TAKES_KEY, TAKES_OPTIONS, DEFAULT_TAKES, store)
export const writeTakes = (v, store = globalThis.localStorage) => write(TAKES_KEY, TAKES_OPTIONS, v, store)
export const readStability = (store = globalThis.localStorage) => read(STABILITY_KEY, STABILITY_OPTIONS, DEFAULT_STABILITY, store)
export const writeStability = (v, store = globalThis.localStorage) => write(STABILITY_KEY, STABILITY_OPTIONS, v, store)

/** Голос Пита для запроса озвучки: пресет «спокойный учитель» */
export const pitVoice = (store = globalThis.localStorage) => ({ voiceSettings: { stability: readStability(store), similarity_boost: 0.75, style: 0, use_speaker_boost: true } })

const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0 }
const readAll = store => { try { const v = JSON.parse(store?.getItem(REF_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
/** Эталон диктора who ('pit' | 'mia' | id голоса): { medianHz, pace, n } или null, пока принято меньше трёх дублей */
export function readRef(who, store = globalThis.localStorage) {
  const list = Array.isArray(readAll(store)[who]) ? readAll(store)[who] : []
  return list.length >= 3 ? { medianHz: Math.round(median(list.map(x => x.hz).filter(Boolean))), pace: +median(list.map(x => x.pace).filter(Boolean)).toFixed(4), n: list.length } : null
}
/** Добавить принятый дубль в эталон */
export function pushRef(who, metrics, store = globalThis.localStorage) {
  if (!(metrics?.medianHz > 0) || !(metrics?.pace > 0) || metrics.short) return // короткие реплики темп эталона не задают
  const all = readAll(store)
  all[who] = [...(Array.isArray(all[who]) ? all[who] : []), { hz: metrics.medianHz, pace: metrics.pace }].slice(-REF_KEEP)
  try { store?.setItem(REF_KEY, JSON.stringify(all)) } catch { /* эталон не сохранился — проверка идёт без него */ }
}

/** Разобрать файл в сэмплы: { samples, rate } или null (нет OfflineAudioContext / файл не разобрался) */
export async function decodeFile(file) {
  const Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext
  if (!Ctx || !file?.arrayBuffer) return null
  try {
    const audio = await new Ctx(1, 1, 22050).decodeAudioData(await file.arrayBuffer())
    const n = audio.numberOfChannels, out = new Float32Array(audio.length)
    for (let c = 0; c < n; c++) { const ch = audio.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += ch[i] / n }
    return { samples: out, rate: audio.sampleRate }
  } catch { return null }
}

/**
 * Озвучить текст дублями и вернуть лучший: { file, wordTimings, qc }.
 * qc: { takes — сколько сделано, picked — номер выбранного (с 1), ok, score, problems — проблемы выбранного, checked — проверка была }.
 * speak(text, voice, ctx) — generateSpeech; voice.seed подставляется на каждый дубль. Дубль, упавший с ошибкой, пропускается; упали все — ошибка последнего.
 */
export const canDecode = () => !!(globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext)

export async function bestTake({ say, text = say, voice = null, ctx = null, who = 'pit', takes = readTakes(), speak, decode = decodeFile, check = checkTake, store = globalThis.localStorage, able = canDecode() }) {
  const ref = readRef(who, store), list = []
  if (!able) takes = 1 // звук разобрать нечем — проверки не будет, лишние дубли только тратили бы символы
  let lastError = null
  for (let i = 0; i < Math.max(1, takes); i++) {
    try {
      const v = { ...(voice ?? {}), seed: SEED_BASE + i }
      const res = await (ctx ? speak(say, v, ctx) : speak(say, v))
      const pcm = await decode(res.file)
      list.push({ ...res, n: i + 1, qc: pcm ? check({ ...pcm, text, wordTimings: res.wordTimings ?? [], ref, expressive: who === 'mia' }) : null })
    } catch (e) { lastError = e }
  }
  if (!list.length) throw lastError ?? new Error('озвучка не получилась')
  const best = [...list].sort((a, b) => (a.qc && !a.qc.ok ? 1 : 0) - (b.qc && !b.qc.ok ? 1 : 0) || (a.qc?.score ?? 0) - (b.qc?.score ?? 0) || a.n - b.n)[0]
  if (best.qc?.ok) pushRef(who, best.qc.metrics, store)
  return { file: best.file, wordTimings: best.wordTimings, qc: { takes: list.length, picked: best.n, checked: !!best.qc, ok: best.qc ? best.qc.ok : true, score: best.qc?.score ?? null, problems: best.qc?.problems ?? [], metrics: best.qc?.metrics ?? null } }
}
