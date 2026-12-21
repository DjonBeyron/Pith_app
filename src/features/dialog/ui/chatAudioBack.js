import { preloadSounds, unlockAudio } from '../../../shared/lib/sounds.js'
import { shutAllMics } from '../../../shared/lib/gameMicLeave.js'
import { dialogSound } from './dialogSound.js'

// Возврат из репетиции / кафе в чат (владелец 2026-12-21: «в чате горит микрофон», «звуки интерфейса в чате очень тихие», «после кафе звуков нет»).
// Журналы чата v3.3.571: запуск звука игры закрывает контекст и элементы звуков интерфейса, а после игры их некому создать заново — чат создавал их сам, вне касания
// (iPhone: опоздание 1,6 с или отказ), и поток микрофона оставался «жив, выключен» (сессия записи — вывод тихий, точка микрофона горит).
// Поэтому В КАСАНИИ, которым ученик уходит в чат (стрелка репетиции, тап по коробке пиццы): звук игры закрыт, микрофон закрыт по-настоящему, аудиосессия сброшена, как при
// выходе из «Встряхни память» (gameMicLeave.shutAllMics), и тут же, тем же касанием, звуки интерфейса созданы заново — как на старте обычного урока.
// Без касания (byTap = false: пиццу не тронули, сцена ушла сама) микрофон закрывается так же, а звуки вернёт первое касание в чате (DialogChat.wake).
const REAL = { end: () => dialogSound.end(), shut: shutAllMics, preload: preloadSounds, unlock: unlockAudio }

export function backToChatAudio(why, { byTap = true, deps = REAL } = {}) {
  try { deps.end() } catch { /* звук игры уже закрыт */ }
  try { deps.shut(why) } catch { /* микрофона нет */ }
  if (!byTap) return
  try { deps.preload(); deps.unlock() } catch { /* нет Web Audio — чат создаст звуки сам */ }
}
