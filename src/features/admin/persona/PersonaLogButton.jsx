import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { fdbgLog } from '../../../shared/lib/feedDebug.js'
import { feedSoundReport } from '../../feed/feedSoundReport.js'
import { personaLogShown } from './personaLog.js'
import '../../../styles/persona-log.css'

// «📤 лог» для админа, который смотрит приложение чужими глазами (режим «я новенький» / «режим пользователя»): в этих режимах админский
// интерфейс спрятан, а отправить журнал с экрана, где что-то сломалось, нужно именно оттуда. Малозаметная кнопка у левого края; та же
// отправка в GitHub и то же окно комментария, что в шестерёнке игры и Админке (SendLogButton → send-log). Настоящим ученикам не рисуется
// (personaLog.js). К журналу прикладывается состояние звука ленты: трасса жеста звука, видео пула, аудио сцен, журнал ленты.
function feedFile() {
  let text = ''
  try { text = `${feedSoundReport()}\n\nжурнал ленты:\n${fdbgLog()}` } catch (e) { text = `состояние ленты не собралось: ${e?.message ?? e}` }
  return { name: `pithy-feed-sound-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`, text }
}

export default function PersonaLogButton({ isRealAdmin, newbie, userMode, tab }) {
  if (!personaLogShown({ isRealAdmin, newbie, userMode, tab })) return null
  return (
    <SendLogButton
      className="personaLogBtn" icon="📤" title="Отправить лог в GitHub" aria-label="Отправить лог в GitHub" data-testid="persona-log"
      send={(comment, opts) => sendLogs({ comment, ...opts, extra: [feedFile()] })}
    />
  )
}
