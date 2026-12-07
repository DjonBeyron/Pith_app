import { useEffect, useState } from 'react'

const load = () => import('./localTtsBundle.js')

// Кнопка «Скачать установщик»: zip со всем, что нужно на ПК (собирается в браузере, localTtsBundle.js). Распаковать в любую папку → install.bat.
// have — версия пускателя, работающего на ПК (null — связи нет): если в приложении новее, просим скачать и распаковать поверх.
export default function LocalTtsDownload({ have = null }) {
  const [msg, setMsg] = useState('')
  const [fresh, setFresh] = useState(null)
  useEffect(() => { let live = true; if (have != null) load().then(m => live && setFresh(m.BUNDLE_LAUNCHER)).catch(() => {}); return () => { live = false } }, [have])
  const get = async () => { try { (await load()).downloadBundle(); setMsg('Архив скачан: распакуйте в любую папку (например C:\\pithy-local-tts) и запустите install.bat') } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const old = have != null && fresh != null && have < fresh
  return (
    <div className="aspRow" data-testid="ltt-download">
      <button type="button" className={have == null || old ? 'aspSay' : 'aspChip'} onClick={get} data-testid="ltt-download-btn">⬇ Скачать установщик (zip)</button>
      {old && <span className="aspHint aspBad" role="alert">На компьютере старая версия программы. Скачайте архив, распакуйте поверх прежней папки и запустите install.bat ещё раз.</span>}
      {msg && <span className="aspHint" role="status">{msg}</span>}
    </div>
  )
}
