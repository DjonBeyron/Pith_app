import { useState } from 'react'
import useMoss from './useMoss.js'
import MossSetup from './MossSetup.jsx'
import MossTune from './MossTune.jsx'
import MossDesign from './MossDesign.jsx'
import MossVoiceModel from './MossVoiceModel.jsx'
import LocalTtsVoices from '../LocalTtsVoices.jsx'
import LocalTtsTrain from '../LocalTtsTrain.jsx'
import LocalTtsTry from '../LocalTtsTry.jsx'
import LocalTtsInstall from '../LocalTtsInstall.jsx'
import '../../../../styles/admin-moss.css'

const PAGES = [['setup', 'Установка и сервер'], ['voices', 'Голоса'], ['clone', 'Обучение по образцу'], ['design', 'Придумать голос'], ['tune', 'Дообучение модели'], ['try', 'Проба']]

// «Озвучка ПК» → подвкладка «MOSS» (MOSS-TTS v1.5, 4 млрд параметров, звук 48 кГц; владелец 2026-12-11). Страницы: «Установка и сервер» (папка → всё ставится само), «Голоса» (пресеты, кто Пит и кто Мия),
// «Обучение по образцу» (простое: голос из куска записи, модель не меняется), «Дообучение модели» (настоящее: модель учится на часе фраз), «Проба».
// «Голоса», «Обучение по образцу» и «Проба» — те же экраны, что у Квина, с eng="moss". Дообучение открыто, как только MOSS установлен: во время него сервер выключен.
export default function MossTab({ st, offline, refresh }) {
  const m = st?.moss
  const on = m?.server === 'on'
  const moss = useMoss(on)
  const [page, setPageRaw] = useState(() => { try { return sessionStorage.getItem('pithy_moss_page') || 'setup' } catch { return 'setup' } }) // ушли на другую вкладку и вернулись — остаёмся на том же разделе
  const setPage = id => { setPageRaw(id); try { sessionStorage.setItem('pithy_moss_page', id) } catch { /* приватный режим */ } }
  const open = id => id === 'setup' || (id === 'tune' ? !!m?.installed : on)
  const at = open(page) ? page : 'setup'
  if (offline) return <div className="lttOff" role="alert"><p><b>Нет связи с программой на компьютере.</b> Если она ещё не установлена — поставьте её отсюда: выберите папку, и программа, а за ней и MOSS с моделью, установятся туда.</p><LocalTtsInstall eng="moss" /><p>Python ставить не нужно: если его нет, install.bat сам скачает свой в эту же папку.</p></div>
  if (st && !m) return <p className="aspHint" data-testid="moss-old">Движок MOSS появится после обновления программы на ПК (сообщение выше).</p>
  if (!m) return <p className="aspHint">Проверяю связь с компьютером…</p>
  return (
    <>
      <nav className="lttNav" aria-label="Разделы движка MOSS">
        {PAGES.map(([id, name]) => (
          <button key={id} type="button" className={at === id ? 'aspChip aspChipOn' : 'aspChip'} disabled={!open(id)} onClick={() => setPage(id)} data-testid={`moss-page-${id}`}>
            {name}{id === 'voices' && on ? ` · ${moss.voices.length}` : ''}{id === 'setup' ? <i className="lttDot" data-on={on ? '' : undefined} /> : null}{id === 'tune' && m.training ? ' · идёт' : ''}
          </button>
        ))}
      </nav>
      {m.installed && !on && !m.training && <p className="aspHint" role="status" data-testid="moss-need-server">«Голоса», «Обучение по образцу», «Придумать голос» и «Проба» откроются, когда сервер MOSS работает{m.server === 'starting' ? ' — он запускается, подождите до пары минут.' : ' — нажмите «Запустить» ниже, в блоке «Сервер MOSS».'}</p>}
      {at === 'setup' && <MossSetup m={m} refresh={refresh} idleStop={st?.idle_stop ?? 20} />}
      {at === 'voices' && <LocalTtsVoices voices={moss.voices} roles={moss.roles} refresh={moss.refresh} eng="moss" extra={v => <MossVoiceModel voice={v} models={m.models ?? []} main={m.model} load={moss.load} refresh={moss.refresh} />} />}
      {at === 'voices' && moss.voices.length === 0 && <div className="aspRow"><button type="button" className="aspChip" onClick={() => setPage('clone')}>Сделать голос из своей записи</button></div>}
      {at === 'clone' && <LocalTtsTrain make={moss.make} refresh={moss.refresh} onVoices={() => setPage('voices')} eng="moss" />}
      {at === 'design' && <MossDesign job={moss.job} voices={moss.voices} roles={moss.roles} refresh={moss.refresh} tuned={!!m.model} />}
      {at === 'tune' && <MossTune m={m} moss={moss} refresh={refresh} />}
      {at === 'try' && (moss.voices.length > 0 ? <LocalTtsTry voices={moss.voices} eng="moss" /> : <p className="aspHint">Сначала создайте голос — в «Обучении по образцу».</p>)}
    </>
  )
}
