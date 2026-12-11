import { useState } from 'react'
import useLocalTts from './useLocalTts.js'
import { LAUNCHER_NEED } from '../../../shared/lib/localTts/localTtsControl.js'
import LocalTtsServer from './LocalTtsServer.jsx'
import LocalTtsVoices from './LocalTtsVoices.jsx'
import LocalTtsTrain from './LocalTtsTrain.jsx'
import LocalTtsDesign from './LocalTtsDesign.jsx'
import LocalTtsTry from './LocalTtsTry.jsx'
import '../../../styles/admin-speech.css'
import '../../../styles/admin-local-tts.css'

const PAGES = [['server', 'Сервер'], ['voices', 'Голоса'], ['train', 'Обучение'], ['design', 'Придумать голос'], ['try', 'Проба']]

// Админ → «Озвучка ПК»: всё про озвучку на своём компьютере вместо ElevenLabs. Разделы — отдельными страницами (владелец 2026-12-11: «интерфейс удобней, блоками раздели обучение и так далее»):
// «Сервер» (чем озвучивать, установить / запустить, лог), «Голоса» (пресеты; кто Пит, кто Мия), «Обучение» (голос из своей записи), «Придумать голос» (Мия и по описанию), «Проба».
// Пока сервер не работает, открыт только «Сервер». Работает в Chrome на компьютере, где стоит пускатель (tools/local-tts/install.bat — один раз).
export default function AdminLocalTtsTab() {
  const { st, offline, why, voices, job, make, refresh } = useLocalTts()
  const on = st?.server === 'on'
  const [page, setPage] = useState('server')
  const at = on ? page : 'server'
  return (
    <div className="lttWrap" data-testid="admin-local-tts">
      <nav className="lttNav" aria-label="Разделы озвучки на ПК">
        {PAGES.map(([id, name]) => (
          <button key={id} type="button" className={at === id ? 'aspChip aspChipOn' : 'aspChip'} disabled={!on && id !== 'server'} onClick={() => setPage(id)} data-testid={`ltt-page-${id}`}>
            {name}{id === 'voices' && on ? ` · ${voices.length}` : ''}{id === 'server' ? <i className="lttDot" data-on={on ? '' : undefined} /> : null}
          </button>
        ))}
      </nav>
      {st?.launcher != null && st.launcher < LAUNCHER_NEED && <p className="lttOff" role="alert" data-testid="ltt-old">На ПК старая версия озвучки ({st.launcher}, нужна {LAUNCHER_NEED}): новое (яркость и громкость в «Пробе», этапы создания голоса) там не работает. Откройте «Сервер» → «Скачать установщик (zip)», распакуйте поверх прежней папки и запустите install.bat.</p>}
      {at === 'server' && <LocalTtsServer st={st} offline={offline} why={why} refresh={refresh} />}
      {at === 'server' && !on && st && <p className="aspHint">Голоса, обучение и проба откроются, когда сервер заработает.</p>}
      {at === 'voices' && <LocalTtsVoices voices={voices} refresh={refresh} />}
      {at === 'voices' && voices.length === 0 && <div className="aspRow"><button type="button" className="aspChip" onClick={() => setPage('train')}>Обучить на своей записи</button><button type="button" className="aspChip" onClick={() => setPage('design')}>Придумать голос</button></div>}
      {at === 'train' && <LocalTtsTrain make={make} refresh={refresh} onVoices={() => setPage('voices')} />}
      {at === 'design' && <LocalTtsDesign job={job} refresh={refresh} />}
      {at === 'try' && (voices.length > 0 ? <LocalTtsTry voices={voices} /> : <p className="aspHint">Сначала создайте голос — в «Обучении» или в «Придумать голос».</p>)}
    </div>
  )
}
