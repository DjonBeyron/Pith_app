import { useState } from 'react'
import useLocalTts from './useLocalTts.js'
import { localEngine } from '../../../shared/lib/localTtsApi.js'
import LocalTtsUpdate from './LocalTtsUpdate.jsx'
import useLocalTtsAuto from './useLocalTtsAuto.js'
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
  const auto = useLocalTtsAuto(st, tts.refresh)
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
      <LocalTtsUpdate have={st?.launcher ?? null} idle={!!st && st.job?.state !== 'run' && st.moss?.job?.state !== 'run' && !st.moss?.training} serving={!!st && [st.server, st.moss?.server].some(s => s === 'on' || s === 'starting')} refresh={tts.refresh} />
      {auto && <p className="aspHint" role="status" data-testid="ltt-auto">{auto}</p>}
      {eng === 'qwen' ? <LocalTtsQwen {...tts} /> : <MossTab st={st} offline={tts.offline} refresh={tts.refresh} />}
    </div>
  )
}
