// Рот Мии по звуку (владелец 2026-12-08: «рот неверно подстраивается под звуки, даже первая реплика»): огибающая громкости берётся из самого файла реплики —
// из уже декодированного буфера озвучки (dialogBufferAudio.voiceBuffer), считается один раз на файл. Рот сцены (mouthSync, опция lv) открывается по ней в момент
// currentTime, а не по таймингам слов. Буфера нет (звук игры выключен, файл не декодировался) — null: рот идёт по таймингам, как раньше.
import { voiceBuffer } from './dialogBufferAudio.js'
import { levelsOf, voiceEnvOf } from '../../../shared/lib/voiceEnv.js'

export { levelsOf }
const cache = new WeakMap() // AudioBuffer → { hz, levels }

/** src — адрес файла реплики (blob прогрева) → огибающая | null */
export function mouthEnvOf(src, bufferOf = voiceBuffer) {
  const ready = voiceEnvOf(src) // посчитана при прогреве озвучки (useVoiceWarm.js)
  if (ready) return ready
  const buf = src ? bufferOf(src) : null
  if (!buf?.getChannelData) return null
  if (!cache.has(buf)) cache.set(buf, levelsOf(buf.getChannelData(0), buf.sampleRate))
  return cache.get(buf)
}
