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

export function setVoiceEnv(keys, lv) { if (lv) for (const k of keys) if (k) reg.set(k, lv) }
export const voiceEnvOf = key => (key ? reg.get(key) ?? null : null)
export function dropVoiceEnv(keys) { for (const k of keys) reg.delete(k) }
