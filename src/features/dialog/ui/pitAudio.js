// Голос Пита-подсказчика: играет через общий <audio> сцен (sceneAudioUnlock.getSceneAudioElement) — его iPhone уже открыл жестом «Начать» (тот же элемент, что у Мии),
// поэтому автозапуск без нового жеста разрешён. Звучит только то, что озвучено (dialog.voice → withVoice); нет озвучки или браузер отказал — остаётся текст (onEnded зовётся сразу). Исход пишется в журнал.
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { dlog } from './dialogLog.js'
import { dialogSound } from './dialogSound.js'

export function playPitUrl(url, srcOf = null, onEnded = null) {
  if (!url) return false
  dialogSound.prepare(srcOf?.(url) ?? url, 1) // сцена финала: голос буфером игры (dialogSound.js); вне сцены — общий <audio>
  const el = getSceneAudioElement()
  if (!el) return false
  try {
    el.pause()
    el.src = srcOf?.(url) ?? url // прогретый blob (useVoiceWarm) — играет сразу
    el.currentTime = 0
    if (onEnded) el.addEventListener('ended', onEnded, { once: true }) // конец голосового: чат показывает следующее сообщение
    const p = el.play()
    p?.then?.(() => dlog('pit', { audio: 'играет' }), e => { dlog('pit', { audio: 'отказ', err: e?.name ?? String(e) }); onEnded?.() })
    return true
  } catch (e) {
    dlog('pit', { audio: 'ошибка', err: String(e) })
    return false
  }
}

export function stopPitAudio() {
  try { getSceneAudioElement()?.pause() } catch { /* нечего останавливать */ }
}
