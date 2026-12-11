import { useState } from 'react'
import useLocalTts from './useLocalTts.js'
import { LAUNCHER_NEED } from '../../../shared/lib/localTts/localTtsControl.js'
import { localEngine } from '../../../shared/lib/localTtsApi.js'
import LocalTtsProvider from './LocalTtsProvider.jsx'
import LocalTtsQwen from './LocalTtsQwen.jsx'
import MossTab from './moss/MossTab.jsx'
import '../../../styles/admin-speech.css'
import '../../../styles/admin-local-tts.css'

const ENGINES = [['qwen', 'Квин', 'Qwen3-TTS · 24 кГц'], ['moss', 'MOSS', 'MOSS-TTS v1.5 · 48 кГц · дообучение']]

// Админ → «Озвучка ПК»: озвучка на своём компьютере вместо ElevenLabs. Сверху — чем озвучивать во всех редакторах; ниже две подвкладки-движка (владелец 2026-12-11):
// «Квин» (Qwen3-TTS — всё, что было раньше: LocalTtsQwen.jsx) и «MOSS» (MOSS-TTS v1.5: установка в свою папку, голоса по образцу, настоящее дообучение — moss/MossTab.jsx).
// У движков отдельные серверы, отдельные пресеты голосов и настройки; данные каждого обновление программы не трогает. Работает в Chrome на компьютере, где стоит пускатель.
export default function AdminLocalTtsTab() {
  const tts = useLocalTts()
  const { st } = tts
  const [eng, setEng] = useState(localEngine)
  return (
    <div className="lttWrap" data-testid="admin-local-tts">
      <LocalTtsProvider onPick={id => id !== 'eleven' && setEng(id)} />
      <nav className="lttNav lttEngines" aria-label="Движок озвучки на ПК">
        {ENGINES.map(([id, name, hint]) => (
          <button key={id} type="button" className={eng === id ? 'lttEngine lttEngineOn' : 'lttEngine'} onClick={() => setEng(id)} data-testid={`ltt-eng-${id}`}>
            <b>{name}<i className="lttDot" data-on={(id === 'qwen' ? st?.server : st?.moss?.server) === 'on' ? '' : undefined} /></b><span>{hint}</span>
          </button>
        ))}
      </nav>
      {st?.launcher != null && st.launcher < LAUNCHER_NEED && <p className="lttOff" role="alert" data-testid="ltt-old">На ПК старая версия программы озвучки ({st.launcher}, нужна {LAUNCHER_NEED}): новое (движок MOSS, разбор образца сразу) там не работает. Откройте «Квин» → «Сервер» → «Скачать установщик (zip)», распакуйте поверх прежней папки и запустите install.bat. Голоса и настройки сохранятся.</p>}
      {eng === 'qwen' ? <LocalTtsQwen {...tts} /> : <MossTab st={st} offline={tts.offline} refresh={tts.refresh} />}
    </div>
  )
}
