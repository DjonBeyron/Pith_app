// Огибающая громкости файлов озвучки для рта «по звуку» (владелец 2026-12-08: рот Мии и кружка Пита не совпадал с голосом): тайминги слов приблизительны
// (русский текст и «Мой ПК» — распознаватель), а громкость самого файла точна. Файл один раз декодируется OfflineAudioContext (аудиосессию не трогает),
// огибающая кладётся в общий список по адресам файла (ссылка и blob прогрева); сцены v2 (scenePlayLine.js) берут её по адресу реплики. Кладёт только финал-диалог
// (useVoiceWarm.js) — остальные сцены приложения идут как раньше. shared/lib фич не импортирует.
export const MOUTH_HZ = 40
const DECODE_RATE = 22050
const reg = new Map() // адрес → { hz, levels }

/** Моно-сэмплы → { hz, levels: Float32Array 0…1 }: RMS окна к 90-му перцентилю громких окон (один громкий слог не «гасит» остальные); тишина — null */
export function levelsOf(samples, sampleRate, hz = MOUTH_HZ) {
  const hop = sampleRate / hz, n = Math.ceil((samples?.length ?? 0) / hop)
  if (!n) return null
  const rms = new Float32Array(n)
  for (let w = 0; w < n; w++) {
    const from = Math.round(w * hop), to = Math.min(samples.length, Math.round((w + 1) * hop))
    let sum = 0
    for (let i = from; i < to; i++) sum += samples[i] * samples[i]
    rms[w] = to > from ? Math.sqrt(sum / (to - from)) : 0
  }
  const loud = [...rms].filter(x => x > 1e-4).sort((a, b) => a - b)
  const ref = loud.length ? loud[Math.min(loud.length - 1, Math.floor(loud.length * 0.9))] : 0
  if (!(ref > 0)) return null
  return { hz, levels: rms.map(x => Math.min(1, x / ref)) }
}

/** Файл (ArrayBuffer mp3 / wav) → огибающая | null (нет OfflineAudioContext, файл не декодируется) */
export async function computeVoiceEnv(arrayBuffer, Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext) {
  if (!Ctx) return null
  try { const a = await new Ctx(1, 1, DECODE_RATE).decodeAudioData(arrayBuffer); return levelsOf(a.getChannelData(0), a.sampleRate) } catch { return null }
}

const readyAt = new WeakMap() // огибающая → когда положена в список (performance.now()): диагностика рта пишет, успела ли она к старту реплики
export function setVoiceEnv(keys, lv) { if (!lv) return; if (!readyAt.has(lv)) readyAt.set(lv, globalThis.performance?.now?.() ?? Date.now()); for (const k of keys) if (k) reg.set(k, lv) }
export const voiceEnvOf = key => (key ? reg.get(key) ?? null : null)
export const voiceEnvReadyAt = lv => (lv && typeof lv === 'object' ? readyAt.get(lv) ?? null : null)
export function dropVoiceEnv(keys) { for (const k of keys) reg.delete(k) }

// Очередь расчёта (журнал iPhone 2026-12-25: первый запуск кружка — «рот не по огибающей», через 39 с — по огибающей). Раньше каждый скачанный файл карты озвучки (их десятки)
// сразу шёл в decodeAudioData, декодирования вставали в очередь браузера в порядке докачки, и огибающая файла кружка ждала их все — дольше, чем длится сам кружок.
// Теперь расчёты идут ПО ОДНОМУ (главный поток между ними свободен: декодирование — вне его, свёртка в уровни — единицы миллисекунд на файл), а срочный (urgent — файл кружка,
// который вот-вот нажмут) встаёт в голову очереди и ждёт не больше одного чужого декодирования. Повторная просьба о том же адресе новую работу не заводит (и может поднять её в голову).
// bytes() → ArrayBuffer | Promise; keep() → false — результат уже не нужен (чат закрыли): в список не кладётся.
const queue = [], byKey = new Map()
let busy = false
function pump(compute) {
  if (busy || !queue.length) return
  busy = true
  const job = queue.shift()
  Promise.resolve().then(job.bytes).then(compute).catch(() => null).then(lv => {
    for (const k of job.keys) if (byKey.get(k) === job) byKey.delete(k)
    if (lv && job.keeps.some(f => f())) setVoiceEnv(job.keys, lv)
    busy = false
    job.done(lv)
    pump(compute)
  })
}
/** Посчитать огибающую файла и положить по адресам keys. → Promise<огибающая | null> */
export function requestVoiceEnv(keys, bytes, { urgent = false, keep = () => true, compute = computeVoiceEnv } = {}) {
  const ks = keys.filter(Boolean)
  const have = ks.map(voiceEnvOf).find(Boolean)
  if (have) { setVoiceEnv(ks, have); return Promise.resolve(have) }
  let job = ks.map(k => byKey.get(k)).find(Boolean)
  if (job) {
    for (const k of ks) if (!job.keys.includes(k)) job.keys.push(k)
    job.keeps.push(keep)
    const i = queue.indexOf(job)
    if (urgent && i > 0) { queue.splice(i, 1); queue.unshift(job) }
  } else {
    job = { keys: [...ks], bytes, keeps: [keep] }
    job.promise = new Promise(r => { job.done = r })
    if (urgent) queue.unshift(job); else queue.push(job)
  }
  for (const k of ks) byKey.set(k, job)
  pump(compute)
  return job.promise
}
