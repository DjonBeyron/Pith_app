import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { resolveVoiceFlags } from '../../../scene/v2/sceneOptions.js'

// Кому подходит кольцо «по часам звука» (useSceneClockRing.js) в кружках обычных уроков. Оно ведёт кольцо по часам ОДНОГО общего <audio> и по длинам файлов
// оригинала, поэтому включается само только там, где этого достаточно: у каждой реплики свой файл известной длины, сцена не зациклена, без задания
// («Повтори» / «Ответь коту» — сцена ждёт ученика), без озвучки перевода (после оригинала играет второй файл — его в шкале кольца нет) и без реплик-шаблонов
// из частей (цепочка файлов идёт через второй <audio>). Остальные кружки ведёт прежнее кольцо по оценкам и якорям (useSceneProgress.js).
// voice — переопределение флагов озвучки ноды (как у SceneCircleView).
export function clockRingFits(scene, voice = null) {
  const tl = Array.isArray(scene?.timeline) ? scene.timeline : []
  if (!tl.length || scene?.options?.loop || scene?.task) return false
  if (resolveVoiceFlags(scene, voice ?? undefined)?.translation) return false
  return tl.every(l => l?.audioUrl && !Array.isArray(l.segments) && knownDurationSec(l, l.wordTimings) > 0)
}
