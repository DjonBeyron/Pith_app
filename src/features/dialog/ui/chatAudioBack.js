import { preloadSounds, soundCtxState } from '../../../shared/lib/sounds.js'
import { shutAllMics } from '../../../shared/lib/gameMicLeave.js'
import { dialogSound } from './dialogSound.js'
import { clog, audioLine } from './chatLog.js'

// Возврат из репетиции / кафе в чат (владелец 2026-12-21: «в чате горит микрофон», «звуки интерфейса в чате очень тихие», «после кафе звуков нет»).
// Журналы чата v3.3.571: запуск звука игры закрывает контекст и элементы звуков интерфейса, а после игры их некому создать заново — чат создавал их сам, вне касания
// (iPhone: опоздание 1,6 с или отказ), и поток микрофона оставался «жив, выключен» (сессия записи — вывод тихий, точка микрофона горит).
// Поэтому В КАСАНИИ, которым ученик уходит в чат (стрелка репетиции, тап по коробке пиццы): звук игры закрыт, микрофон закрыт по-настоящему, аудиосессия сброшена, как при
// выходе из «Встряхни память» (gameMicLeave.shutAllMics), и тут же, тем же касанием, созданы заново ЭЛЕМЕНТЫ <audio> звуков интерфейса — как на старте обычного урока.
// AudioContext звуков в этом касании НЕ создаётся (владелец 2026-12-23, v3.3.577: «после выхода из репетиции звуки интерфейса очень тихие»; журнал чата: после выхода контекст звуков
// сразу running, «печатает» идёт через Web Audio). Причина: closeAll только НАЧИНАЕТ закрывать контексты игры, а preloadSounds в том же касании уже создавал новый — на странице ни
// на миг не оставалось «ни одного контекста», а iPhone сбрасывает сессию записи (тихий вывод) только когда закрыт последний (gameMicLeave.js, gameAudioRenew.js). После «Встряхни память»
// звуки создаёт следующее касание, уже после сброса, — там громкость обычная. Теперь так же: звуки чата до первого касания идут элементами <audio> (как до репетиции), контекст создаёт
// первое касание в чате (DialogChat.wake). Что и когда сделано — строки audio журнала чата.
// Без касания (byTap = false: пиццу не тронули, сцена ушла сама) микрофон закрывается так же, а звуки вернёт первое касание в чате (DialogChat.wake).
const REAL = { end: () => dialogSound.end(), shut: shutAllMics, preload: preloadSounds, log: clog, audio: audioLine, ctxState: soundCtxState }

export function backToChatAudio(why, { byTap = true, deps = REAL } = {}) {
  const log = (data) => { try { deps.log?.('audio', data) } catch { /* журнал не мешает выходу */ } }
  const line = () => { try { return deps.audio?.() ?? '' } catch { return '' } }
  try { deps.end() } catch { /* звук игры уже закрыт */ }
  log({ выход: why, касание: byTap, до: line() })
  const onReset = res => log({ сброс: res ? `закрыто контекстов ${res.closed ?? 0}${res.kinds?.length ? ` (${res.kinds.join(', ')})` : ''} за ${res.ms ?? '?'} мс${res.timedOut ? `, не успели ${res.timedOut}` : ''}` : 'не делался (идёт игра)', после: line(), ctxЗвуков: deps.ctxState?.() ?? null })
  try { deps.shut(why, { onReset }) } catch { /* микрофона нет */ }
  if (!byTap) return
  try { deps.preload({ context: false }); log({ звуки: 'элементы <audio> созданы этим касанием; AudioContext не создан — его создаст первое касание в чате', сейчас: line() }) } catch { /* нет Audio — чат создаст звуки сам */ }
}
