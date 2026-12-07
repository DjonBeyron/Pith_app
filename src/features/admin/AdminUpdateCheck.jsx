import { useState, useRef, useEffect } from 'react'
import { APP_VERSION } from '../../shared/lib/version.js'
import { checkForUpdate, purgeShellAndReload } from '../../shared/lib/shellClient.js'
import { checkNetVersion } from './updateCheck.js'
import '../../styles/admin-update-check.css'

const HIDE_MS = 5000

// Маленькая кнопка «⟳» слева сверху админки: принудительно проверить, есть ли новая версия, и применить её.
// Механизм проекта: подталкиваем воркер (checkForUpdate force), сверяем /version.json, при новой версии —
// purgeShellAndReload (сброс кеша оболочки + перезагрузка с сети, как у «застрявшего» обновления).
export default function AdminUpdateCheck() {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const say = (text, keep) => {
    setMsg(text)
    clearTimeout(timer.current)
    if (!keep) timer.current = setTimeout(() => setMsg(''), HIDE_MS)
  }

  async function run() {
    if (busy) return
    setBusy(true)
    say('проверяю…', true)
    try { checkForUpdate({ force: true }) } catch { /* без воркера — ок */ }
    const r = await checkNetVersion(APP_VERSION)
    if (r.state === 'update') {
      say(`обновляю до ${r.netVersion}…`, true)
      await purgeShellAndReload()
      return
    }
    say(r.state === 'none' ? `обновлений нет (v${APP_VERSION})` : `не получилось: ${r.reason || 'неизвестно'}`)
    setBusy(false)
  }

  return (
    <div className="auCheck">
      <button type="button" className="auBtn" onClick={run} disabled={busy} title="Проверить обновление" aria-label="Проверить обновление">⟳</button>
      {msg && <span className="auMsg" role="status">{msg}</span>}
    </div>
  )
}
