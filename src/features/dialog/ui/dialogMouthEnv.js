// Рот Мии по звуку (владелец 2026-12-08: «рот неверно подстраивается под звуки, даже первая реплика»): огибающая громкости берётся из самого файла реплики —
// из уже декодированного буфера озвучки (dialogBufferAudio.voiceBuffer), считается один раз на файл. Рот сцены (mouthSync, опция lv) открывается по ней в момент
// currentTime, а не по таймингам слов. Буфера нет (звук игры выключен, файл не декодировался) — null: рот идёт по таймингам, как раньше.
import { voiceBuffer } from './dialogBufferAudio.js'

export const MOUTH_HZ = 40
const cache = new WeakMap() // AudioBuffer → { hz, levels }

/** Моно-сэмплы → { hz, levels: Float32Array 0…1 }: RMS окна к 90-му перцентилю громких окон (один громкий слог не «гасит» остальные) */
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

/** src — адрес файла реплики (blob прогрева) → огибающая | null */
export function mouthEnvOf(src, bufferOf = voiceBuffer) {
  const buf = src ? bufferOf(src) : null
  if (!buf?.getChannelData) return null
  if (!cache.has(buf)) cache.set(buf, levelsOf(buf.getChannelData(0), buf.sampleRate))
  return cache.get(buf)
}
