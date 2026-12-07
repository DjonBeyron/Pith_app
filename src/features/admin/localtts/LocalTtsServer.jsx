import { useEffect, useState } from 'react'
import { launcherLog } from '../../../shared/lib/localTts/localTtsControl.js'
import { runCmd } from './localTtsCmd.js'
import { sendLocalTtsLog } from '../../../shared/lib/localTts/localTtsReport.js'
import { localTtsCfg, setLocalTtsCfg, ttsProvider, setTtsProvider } from '../../../shared/lib/localTtsApi.js'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownload from './LocalTtsDownload.jsx'
import LocalTtsDownloadBar from './LocalTtsDownloadBar.jsx'

const STATE = { off: 'выключен', starting: 'запускается…', on: 'работает', crashed: 'упал при запуске — смотрите журнал' }

// Вкладка «Озвучка ПК» → блок «Сервер»: чем озвучивать (ElevenLabs / Мой ПК), состояние, кнопки «Установить / Запустить / Перезапустить / Остановить», модель,
// честный ход установки (шаги), журнал с ПК и отправка лога в GitHub. Пускатель не отвечает — что сделать один раз и почему могло не выйти.
export default function LocalTtsServer({ st, offline, why, refresh }) {
  const [provider, setProvider] = useState(ttsProvider)
  const [cfg, setCfg] = useState(localTtsCfg)
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState('')
  const [showLog, setShowLog] = useState(false)
  const busy = st?.job?.state === 'run'
  const downloading = !!st?.download && !(st.download.total && st.download.have >= st.download.total * 0.999) // модель ещё качается; скачана — просто «запускается»
  const noisy = busy || st?.server === 'starting' || st?.server === 'crashed' || showLog
  useEffect(() => {
    if (!noisy || offline) return undefined
    const pull = () => launcherLog(60).then(setLog).catch(() => {})
    pull(); const t = setInterval(pull, 2000); return () => clearInterval(t)
  }, [noisy, offline])
  const pick = p => { setTtsProvider(p); setProvider(p) }
  const cmd = name => runCmd(name, cfg.model, { onMsg: setMsg, refresh })
  return (
    <section className="aspBlock" data-testid="ltt-server">
      <h3 className="aspH">Чем озвучивать во всех редакторах</h3>
      <div className="aspRow">
        <button type="button" className={provider === 'eleven' ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => pick('eleven')}>ElevenLabs</button>
        <button type="button" className={provider === 'local' ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => pick('local')} data-testid="ltt-pick-local">Мой ПК</button>
        <span className="aspHint">Выбор действует на этом устройстве: уроки, сцены, слова, финал.</span>
      </div>
      <h3 className="aspH">Сервер на этом компьютере</h3>
      {offline && (
        <div className="lttOff" role="alert">
          <p><b>Нет связи с программой на компьютере.</b> Сделайте один раз:</p>
          <ol>
            <li>Скачайте установщик кнопкой ниже и распакуйте архив в любую папку.</li>
            <li>Запустите в ней <code>install.bat</code>. Окно напишет шаги и в конце — «ГОТОВО: пускатель работает». Если написано другое — пришлите фото окна.</li>
            <li>Вернитесь сюда: вместо этого сообщения <b>в этом же блоке</b> появятся кнопки «Установить» и «Запустить».</li>
          </ol>
          <p>Нужен Python 3.12 (python.org, при установке отметьте «Add python.exe to PATH»).</p>
          <LocalTtsDownload />
          {why.length > 0 && <ul>{why.map(w => <li key={w}>{w}</li>)}</ul>}
          <button type="button" className="aspChip" onClick={refresh}>Проверить связь</button>
        </div>
      )}
      {st && (
        <>
          <p className="aspHint" role="status" data-testid="ltt-state">
            Состояние: <b className={st.server === 'on' ? 'aspOk' : st.server === 'crashed' ? 'aspBad' : ''}>{st.server === 'starting' && downloading ? 'скачивается модель…' : STATE[st.server]}</b>
            {st.server === 'starting' ? ` · ${st.seconds} с${downloading ? ' (первый запуск: модель — несколько ГБ)' : ' (обычно до минуты)'}` : ''}
            {st.health ? ` · ${st.health.engine}, ${st.health.device === 'cuda' ? 'видеокарта' : 'процессор (медленно)'}` : ''}
            {st.installed ? '' : ' · не установлено'}{st.gpu || st.health ? '' : ' · видеокарта NVIDIA не найдена (будет работать на процессоре, медленно)'}
          </p>
          {st.server === 'starting' && downloading && <LocalTtsDownloadBar d={st.download} />}
          <div className="aspRow">
            <span className="aspHint">Модель:</span>
            {[['1.7B', 'большая (видеокарта от 8 ГБ)'], ['0.6B', 'малая (ноутбук)']].map(([m, label]) => (
              <button key={m} type="button" className={cfg.model === m ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => setCfg(setLocalTtsCfg({ model: m }))}>{label}</button>
            ))}
            <label className="aspLabelInline"><input type="checkbox" checked={cfg.timings} onChange={e => setCfg(setLocalTtsCfg({ timings: e.target.checked }))} /> тайминги слов (для рта и подсветки)</label>
          </div>
          <div className="aspRow">
            {!st.installed && <button type="button" className="aspSay" disabled={busy} onClick={() => cmd('install')} data-testid="ltt-install">Установить</button>}
            {st.installed && st.server !== 'on' && st.server !== 'starting' && <button type="button" className="aspSay" disabled={busy} onClick={() => cmd('start')} data-testid="ltt-start">Запустить</button>}
            {st.installed && <button type="button" className="aspChip" disabled={busy} onClick={() => cmd('restart')} data-testid="ltt-restart">Перезапустить</button>}
            {st.installed && st.server !== 'off' && <button type="button" className="aspChip" disabled={busy} onClick={() => cmd('stop')}>Остановить</button>}
            {st.installed && <button type="button" className="aspChip" disabled={busy} onClick={() => cmd('install')}>Переустановить</button>}
          </div>
          {busy && <ProgressLine done={st.job.step} total={st.job.total} text={st.job.text} unit="шагов установки" />}
          {st.server === 'crashed' && <div className="lttOff" role="alert" data-testid="ltt-crash"><p><b>Сервер не запустился</b>{st.exit != null ? ` (код ${st.exit})` : ''}. Последние строки:</p><pre className="lttLog">{st.last?.length ? st.last.join('\n') : 'нет строк — нажмите «Показать журнал с ПК»'}</pre><p>Нажмите «📤 Лог озвучки в GitHub» и напишите «читай».</p></div>}
          {st.job?.state === 'fail' && <p className="aspHint aspBad" role="alert">Установка не удалась: {st.job.error}</p>}
        </>
      )}
      {msg && <p className="aspHint" role="status" data-testid="ltt-msg">{msg}</p>}
      {st && <LocalTtsDownload have={st.launcher} />}
      <div className="aspRow">
        {st && <button type="button" className="aspChip" onClick={() => setShowLog(v => !v)}>{showLog ? 'Скрыть журнал' : 'Показать журнал с ПК'}</button>}
        <SendLogButton label="📤 Лог озвучки в GitHub" send={sendLocalTtsLog} onResult={setMsg} />
      </div>
      {st && noisy && log && <pre className="lttLog" data-testid="ltt-log">{log}</pre>}
    </section>
  )
}
