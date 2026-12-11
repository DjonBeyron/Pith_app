import { useState } from 'react'
import LocalTtsServer from './LocalTtsServer.jsx'
import LocalTtsVoices from './LocalTtsVoices.jsx'
import LocalTtsTrain from './LocalTtsTrain.jsx'
import LocalTtsDesign from './LocalTtsDesign.jsx'
import LocalTtsTry from './LocalTtsTry.jsx'

const PAGES = [['server', 'Сервер'], ['voices', 'Голоса'], ['train', 'Обучение'], ['design', 'Придумать голос'], ['try', 'Проба']]

// «Озвучка ПК» → подвкладка «Квин» (движок Qwen3-TTS, звук 24 кГц): разделы отдельными страницами (владелец 2026-12-11: «интерфейс удобней, блоками раздели обучение и так далее»):
// «Сервер» (установить / запустить, лог), «Голоса» (пресеты; кто Пит, кто Мия), «Обучение» (голос из своей записи), «Придумать голос» (Мия и по описанию), «Проба».
// Пока сервер не работает, открыт только «Сервер».
export default function LocalTtsQwen({ st, offline, why, voices, job, make, refresh }) {
  const on = st?.server === 'on'
  const [page, setPage] = useState('server')
  const at = on ? page : 'server'
  return (
    <>
      <nav className="lttNav" aria-label="Разделы движка Квин">
        {PAGES.map(([id, name]) => (
          <button key={id} type="button" className={at === id ? 'aspChip aspChipOn' : 'aspChip'} disabled={!on && id !== 'server'} onClick={() => setPage(id)} data-testid={`ltt-page-${id}`}>
            {name}{id === 'voices' && on ? ` · ${voices.length}` : ''}{id === 'server' ? <i className="lttDot" data-on={on ? '' : undefined} /> : null}
          </button>
        ))}
      </nav>
      {at === 'server' && <LocalTtsServer st={st} offline={offline} why={why} refresh={refresh} />}
      {at === 'server' && !on && st && <p className="aspHint">Голоса, обучение и проба откроются, когда сервер заработает.</p>}
      {at === 'voices' && <LocalTtsVoices voices={voices} refresh={refresh} />}
      {at === 'voices' && voices.length === 0 && <div className="aspRow"><button type="button" className="aspChip" onClick={() => setPage('train')}>Обучить на своей записи</button><button type="button" className="aspChip" onClick={() => setPage('design')}>Придумать голос</button></div>}
      {at === 'train' && <LocalTtsTrain make={make} refresh={refresh} onVoices={() => setPage('voices')} />}
      {at === 'design' && <LocalTtsDesign job={job} refresh={refresh} />}
      {at === 'try' && (voices.length > 0 ? <LocalTtsTry voices={voices} /> : <p className="aspHint">Сначала создайте голос — в «Обучении» или в «Придумать голос».</p>)}
    </>
  )
}
