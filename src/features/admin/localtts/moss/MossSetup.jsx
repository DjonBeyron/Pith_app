import { useEffect, useState } from 'react'
import { launcherLog } from '../../../../shared/lib/localTts/localTtsControl.js'
import { mossCmd } from '../../../../shared/lib/localTts/mossControl.js'
import { sendLocalTtsLog } from '../../../../shared/lib/localTts/localTtsReport.js'
import SendLogButton from '../../../../shared/ui/SendLogButton.jsx'
import ProgressLine from '../../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownloadBar from '../LocalTtsDownloadBar.jsx'
import LocalTtsBoot from '../LocalTtsBoot.jsx'

const STATE = { off: 'выключен', starting: 'запускается (модель грузится в видеокарту, до пары минут)…', on: 'работает', crashed: 'упал при запуске — смотрите журнал' }

// MOSS → «Установка и сервер»: владелец указывает папку и жмёт «Установить» — пускатель сам ставит туда всё (установщик пакетов, Python 3.12, PyTorch и пакеты нужных версий, код и модель MOSS-TTS)
// и показывает честный ход по шагам. В этой же папке лежат данные (голоса, наборы фраз, дообученные модели): переустановка их не трогает, а на другой ПК папка переносится копированием.
// Ниже — сервер: запустить / остановить и какая модель говорит (базовая или одна из дообученных).
export default function MossSetup({ m, refresh, idleStop = 20 }) {
  const [home, setHome] = useState(m.home || m.suggest)
  const [msg, setMsg] = useState('')
  const [log, setLog] = useState('')
  const [showLog, setShowLog] = useState(false)
  const busy = m.job?.state === 'run'
  const noisy = busy || m.server === 'starting' || m.server === 'crashed' || showLog
  useEffect(() => {
    if (!noisy) return undefined
    const pull = () => launcherLog(80).then(setLog).catch(() => {})
    pull(); const t = setInterval(pull, 2000); return () => clearInterval(t)
  }, [noisy])
  const cmd = async (name, body, text) => { setMsg(`${text}…`); try { await mossCmd(name, body); setMsg(''); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const tight = m.free_gb != null && m.free_gb < 60
  return (
    <section className="aspBlock" data-testid="moss-setup">
      <h3 className="aspH">Папка MOSS на этом компьютере</h3>
      <label className="aspLabel">Полный путь к папке (создастся сама; лучше на быстром диске, где свободно от 60 ГБ)
        <input className="aspInput" value={home} onChange={e => setHome(e.target.value)} placeholder="D:\pithy-moss" disabled={busy} data-testid="moss-home" /></label>
      <div className="aspRow">
        <button type="button" className={m.installed ? 'aspChip' : 'aspSay'} disabled={busy || !home.trim() || m.training} onClick={() => cmd('install', { home: home.trim() }, 'Запускаю установку')} data-testid="moss-install">{m.installed && home.trim() === m.home ? 'Переустановить (данные сохранятся)' : 'Установить в эту папку'}</button>
        {busy && <button type="button" className="aspChip" onClick={() => cmd('install-stop', {}, 'Останавливаю установку')} data-testid="moss-install-stop">Остановить установку</button>}
        {m.home && <span className="aspHint">Сейчас: <code>{m.home}</code>{m.installed ? ' — установлено' : ' — не установлено'}{m.free_gb != null ? ` · свободно ${m.free_gb} ГБ` : ''}</span>}
      </div>
      {tight && <p className="aspHint aspBad" role="alert">На диске мало места: установка занимает около 25 ГБ, каждая дообученная модель — ещё около 9 ГБ.</p>}
      {busy && <ProgressLine done={m.job.step} total={m.job.total} text={m.job.text} stepSec={m.job.sec} unit="шагов установки" eta={false} />}
      {busy && m.download && <LocalTtsDownloadBar d={m.download} />}
      {m.job?.state === 'fail' && <p className="aspHint aspBad" role="alert" data-testid="moss-fail">Установка не удалась — {m.job.error}. Нажмите «Показать журнал» или отправьте лог и напишите «читай». Повторная установка продолжит с уже скачанного.</p>}
      <details className="lttTipsBox"><summary>Что ставится и как перенести на другой компьютер</summary>
        <ul>
          <li>Всё лежит в одной папке: программа установки пакетов и её кэш, Python 3.12, PyTorch и пакеты закреплённых версий, код и модель MOSS-TTS (около 25 ГБ).</li>
          <li>Ваши данные — в подпапке <code>data</code>: голоса, наборы фраз, дообученные модели. Установка, переустановка и обновление программы их не трогают.</li>
          <li>Другой компьютер: скопируйте папку целиком, поставьте там пускатель (zip → install.bat), укажите здесь путь к папке и нажмите «Установить» — модели и пакеты возьмутся из папки, заново почти ничего не скачивается.</li>
          <li>Нужна видеокарта NVIDIA: для озвучки от 12 ГБ памяти, для дообучения — от 24 ГБ.</li>
        </ul>
      </details>

      <h3 className="aspH">Сервер MOSS</h3>
      <p className="aspHint" role="status" data-testid="moss-state">Состояние: <b className={m.server === 'on' ? 'aspOk' : m.server === 'crashed' ? 'aspBad' : ''}>{STATE[m.server]}</b>{m.server === 'starting' ? ` · ${m.seconds} с` : ''}{m.health ? ` · ${m.health.engine}, ${m.health.device === 'cuda' ? 'видеокарта' : 'процессор (очень медленно)'}` : ''}{m.training ? ' · идёт дообучение — сервер включится после него' : ''}</p>
      {m.server === 'starting' && <LocalTtsBoot boot={m.boot} seconds={m.seconds} />}
      {m.installed && <div className="aspRow">
        <span className="aspHint">Какая модель говорит:</span>
        <select className="aspInput" value={m.model} disabled={busy || m.training} onChange={e => cmd('start', { model: e.target.value }, 'Запускаю сервер с выбранной моделью')} aria-label="Модель" data-testid="moss-model">
          <option value="">базовая MOSS-TTS v1.5</option>
          {(m.models ?? []).map(x => <option key={x.path} value={x.path}>дообученная: {x.run} · {x.ckpt.replace('checkpoint-epoch-', 'эпоха ')}</option>)}
        </select>
      </div>}
      <div className="aspRow">
        {m.installed && m.server !== 'on' && m.server !== 'starting' && <button type="button" className="aspSay" disabled={busy || m.training} onClick={() => cmd('start', {}, 'Запускаю сервер')} data-testid="moss-start">Запустить</button>}
        {m.installed && m.server !== 'off' && <button type="button" className="aspChip" disabled={busy} onClick={() => cmd('restart', {}, 'Перезапускаю')}>Перезапустить</button>}
        {m.server !== 'off' && <button type="button" className="aspChip" onClick={() => cmd('stop', {}, 'Останавливаю')}>Остановить</button>}
        <button type="button" className="aspChip" onClick={() => setShowLog(v => !v)}>{showLog ? 'Скрыть журнал' : 'Показать журнал с ПК'}</button>
        <SendLogButton label="📤 Лог озвучки в GitHub" send={sendLocalTtsLog} onResult={setMsg} />
      </div>
      {m.server === 'on' && <p className="aspHint" data-testid="ltt-idle-hint">Модель занимает видеокарту, пока сервер работает. «Остановить» освобождает её сразу. Закрыли вкладку — сервер сам выключится через {idleStop} минут без озвучки.</p>}
      {!m.installed && !busy && <p className="aspHint">Сервер запустится после установки.</p>}
      {m.server === 'crashed' && <div className="lttOff" role="alert" data-testid="moss-crash"><p><b>Сервер MOSS не запустился</b>{m.exit != null ? ` (код ${m.exit})` : ''}. Последние строки:</p><pre className="lttLog">{m.last?.length ? m.last.join('\n') : 'нет строк — нажмите «Показать журнал с ПК»'}</pre><p>Нажмите «📤 Лог озвучки в GitHub» и напишите «читай».</p></div>}
      {msg && <p className="aspHint" role="status" data-testid="moss-msg">{msg}</p>}
      {noisy && log && <pre className="lttLog" data-testid="moss-log">{log}</pre>}
    </section>
  )
}
