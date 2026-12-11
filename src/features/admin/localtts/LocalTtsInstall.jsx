import { useState } from 'react'
import { canPickFolder, installToFolder } from '../../../shared/lib/localTts/pcFolder.js'
import { setAutoPlan } from '../../../shared/lib/localTts/localTtsAuto.js'
import { ttsLog } from '../../../shared/lib/localTts/localTtsLog.js'
import { sendLocalTtsLog } from '../../../shared/lib/localTts/localTtsReport.js'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownload from './LocalTtsDownload.jsx'

const NAMES = { qwen: 'Квин', moss: 'MOSS' }

// «Нет связи с программой на компьютере» → кнопка «Установить»: владелец выбирает (или создаёт) папку в окне браузера, вкладка сама записывает туда программу (pcFolder.js).
// Запустить её браузер не вправе — остаётся один двойной щелчок по install.bat; дальше всё само: как только программа ответит, вкладка шлёт «установить» и «запустить» движка eng
// (план — localTtsAuto.js, исполняет useLocalTtsAuto). Журнал окна установки (install.log) читается из той же папки и уходит в GitHub кнопкой лога. Нет выбора папки (не Chrome) — архив.
export default function LocalTtsInstall({ eng = 'qwen' }) {
  const [step, setStep] = useState(null)
  const [done, setDone] = useState(null) // { name, count }
  const [msg, setMsg] = useState('')
  const can = canPickFolder()
  const run = async () => {
    setMsg(''); setDone(null)
    try {
      const { BUNDLE_FILES } = await import('./localTtsBundle.js')
      const r = await installToFolder(BUNDLE_FILES, { onStep: (d, total, text) => setStep({ done: d, total, text }) })
      if (r) { setDone(r); setAutoPlan({ eng, stage: 'install' }); ttsLog(`[установка из вкладки] в папку «${r.name}» записано файлов: ${r.count}; дальше — ${NAMES[eng]}`) }
    } catch (e) { ttsLog(`[установка из вкладки] не получилось: ${e.message}`); setMsg(`Не получилось: ${e.message}`) }
    setStep(null)
  }
  return (
    <div data-testid="ltt-setup">
      {can && <div className="aspRow">
        <button type="button" className="aspSay" disabled={!!step} onClick={run} data-testid="ltt-setup-go">{done ? 'Установить в другую папку' : 'Установить на этот компьютер'}</button>
        <span className="aspHint">Откроется окно выбора папки — выберите или создайте пустую{eng === 'moss' ? ' на диске, где свободно от 60 ГБ (модель ляжет туда же)' : ''}. Chrome спросит разрешение на запись — разрешите.</span>
      </div>}
      {step && <ProgressLine done={step.done} total={step.total} text={step.text} unit="файлов" eta={false} />}
      {done && <div className="lttDone" role="status" data-testid="ltt-setup-done">
        <p><b>Программа записана в папку «{done.name}»</b> ({done.count} файлов).</p>
        <p>Осталось одно действие руками: откройте эту папку в Проводнике и дважды щёлкните <code>install.bat</code>. Запускать программы браузеру запрещено, поэтому этот щелчок — за вами.</p>
        <p>Дальше всё само: как только программа ответит, здесь начнётся установка движка {NAMES[eng]} с ходом по шагам, а после неё запустится сервер. Эту вкладку не закрывайте.</p>
      </div>}
      {msg && <p className="aspHint aspBad" role="alert">{msg}</p>}
      {!can && <p>Выбор папки из браузера работает в Chrome и Edge на компьютере. Здесь — по-старому: скачайте архив, распакуйте и запустите <code>install.bat</code>.</p>}
      <details className="lttTipsBox"><summary>{can ? 'Не получается — скачать архивом' : 'Архив'}</summary><LocalTtsDownload /></details>
      <div className="aspRow"><SendLogButton label="📤 Лог озвучки в GitHub" send={sendLocalTtsLog} onResult={setMsg} /><span className="aspHint">Если окно установки написало ошибку — отправьте лог: текст окна уйдёт вместе с ним.</span></div>
    </div>
  )
}
