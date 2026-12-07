import useLocalTts from './useLocalTts.js'
import LocalTtsServer from './LocalTtsServer.jsx'
import LocalTtsVoices from './LocalTtsVoices.jsx'
import LocalTtsNewVoice from './LocalTtsNewVoice.jsx'
import LocalTtsTry from './LocalTtsTry.jsx'
import '../../../styles/admin-speech.css'
import '../../../styles/admin-local-tts.css'

// Админ → «Озвучка ПК»: всё про озвучку на своём компьютере вместо ElevenLabs в одном месте — выбор «чем озвучивать», сервер (установить / запустить / перезапустить),
// голоса-пресеты (из своей записи или по описанию; кто Пит, кто Мия), проба фразы, лог в GitHub. Работает в Chrome на компьютере, где стоит пускатель (tools/local-tts/install.bat — один раз).
export default function AdminLocalTtsTab() {
  const { st, offline, why, voices, job, refresh } = useLocalTts()
  const on = st?.server === 'on'
  return (
    <div className="lttWrap" data-testid="admin-local-tts">
      <LocalTtsServer st={st} offline={offline} why={why} refresh={refresh} />
      {on && <LocalTtsVoices voices={voices} refresh={refresh} />}
      {on && <LocalTtsNewVoice job={job} refresh={refresh} />}
      {on && voices.length > 0 && <LocalTtsTry voices={voices} />}
      {!on && st && <p className="aspHint">Голоса и проба появятся, когда сервер заработает.</p>}
    </div>
  )
}
