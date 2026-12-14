import { useEffect, useRef, useState } from 'react'
import { LAUNCHER_NEED } from '../../../shared/lib/localTts/localTtsControl.js'
import { updateLauncher, UPDATE_FROM } from '../../../shared/lib/localTts/launcherUpdate.js'
import { ttsLog } from '../../../shared/lib/localTts/localTtsLog.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownload from './LocalTtsDownload.jsx'

const load = () => import('./localTtsBundle.js').then(m => ({ files: m.BUNDLE_FILES, version: m.BUNDLE_LAUNCHER }))

// Плашка «на ПК старая версия программы озвучки». Пускатель с версии UPDATE_FROM обновляется одной кнопкой прямо отсюда (файлы шлёт вкладка, он заменяет их и перезапускается сам —
// launcherUpdate.js); более старый этого не умеет — ему в последний раз нужен архив и install.bat. Голоса, окружения и модели обновление не трогает.
export default function LocalTtsUpdate({ have, idle = false, serving = false, refresh }) {
  const [step, setStep] = useState(null) // { done, total, text }
  const [msg, setMsg] = useState('')
  const run = async () => {
    setMsg(''); ttsLog(`[обновление] с версии ${have} на ${LAUNCHER_NEED}`)
    try { await updateLauncher({ load, onStep: (done, total, text) => setStep({ done, total, text }) }); setMsg(`Готово: на компьютере версия ${LAUNCHER_NEED}. Серверы озвучки, которые работали, запускаются снова.`); ttsLog('[обновление] готово') }
    catch (e) { ttsLog(`[обновление] не получилось: ${e.message}`); setMsg(`Не получилось: ${e.offline ? 'нет связи с программой на компьютере' : e.message}`) }
    setStep(null); refresh()
  }
  const auto = have != null && have >= UPDATE_FROM && have < LAUNCHER_NEED
  const tried = useRef(false)
  // приложение обновилось, а на ПК прежняя программа — обновляем её сами, без кнопки (один раз за открытие вкладки; не во время установки и дообучения).
  // Сервер озвучки работает — сами не обновляем: обновление перезапускает его, и модель минуту-две грузится заново (владелец 2026-12-14: «зачем запуск после перезагрузки страницы?») — тогда только по кнопке.
  useEffect(() => { if (auto && idle && !serving && !tried.current) { tried.current = true; run() } })
  if (have == null || (have >= LAUNCHER_NEED && !msg)) return null
  if (have >= LAUNCHER_NEED) return <p className="lttDone" role="status" data-testid="ltt-updated">{msg}</p>
  return (
    <div className="lttOff" role="alert" data-testid="ltt-old">
      <p><b>На ПК старая версия программы озвучки</b> ({have}, нужна {LAUNCHER_NEED}): новое там не работает. Голоса, модели и настройки при обновлении сохраняются.</p>
      {auto && <div className="aspRow"><button type="button" className="aspSay" disabled={!!step} onClick={run} data-testid="ltt-update">{step ? 'Обновляю…' : serving ? 'Обновить сейчас' : 'Обновить ещё раз'}</button><span className="aspHint">{serving ? 'Сервер озвучки сейчас работает, поэтому сама программа не обновляется: обновление перезапустит его, и модель минуту-две будет грузиться заново. Нажмите, когда удобно.' : 'Программа на ПК обновляется сама при обновлении приложения — скачивать и запускать ничего не нужно.'}</span></div>}
      {!auto && <><p>Эта версия ещё не умеет обновляться из браузера — <b>в последний раз</b> вручную: скачайте архив, распакуйте поверх прежней папки и запустите <code>install.bat</code>. Дальше обновления ставятся кнопкой прямо здесь.</p><LocalTtsDownload /></>}
      {step && <ProgressLine done={step.done} total={step.total} text={step.text} unit="шагов" eta={false} />}
      {msg && <p role="status" data-testid="ltt-update-msg">{msg}</p>}
    </div>
  )
}
