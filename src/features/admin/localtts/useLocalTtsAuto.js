import { useEffect, useRef, useState } from 'react'
import { launcherCmd, LAUNCHER_NEED } from '../../../shared/lib/localTts/localTtsControl.js'
import { mossCmd } from '../../../shared/lib/localTts/mossControl.js'
import { autoPlan, setAutoPlan, nextAuto, mossStale } from '../../../shared/lib/localTts/localTtsAuto.js'
import { localTtsCfg } from '../../../shared/lib/localTtsApi.js'
import { ttsLog } from '../../../shared/lib/localTts/localTtsLog.js'

const TEXT = { install: 'установка', start: 'запуск сервера' }

// Исполняет «дальше само» (localTtsAuto.js) по живому состоянию пускателя: после установки программы из вкладки сам шлёт «установить» и «запустить» выбранного движка;
// устаревшую после обновления программы установку MOSS повторяет сам (один раз за открытие вкладки). Пока на ПК старая версия программы — ждёт её обновления. → строка «что сделал сам».
export default function useLocalTtsAuto(st, refresh) {
  const [note, setNote] = useState('')
  const busy = useRef(false)
  const redone = useRef(false)
  useEffect(() => {
    if (!st || st.launcher < LAUNCHER_NEED || busy.current) return
    const send = async (eng, cmd, home, why) => {
      busy.current = true
      ttsLog(`[само] ${eng}: ${TEXT[cmd]} (${why})`); setNote(`Сам начал: ${TEXT[cmd]} движка ${eng === 'moss' ? 'MOSS' : 'Квин'} — ${why}.`)
      try { await (eng === 'moss' ? mossCmd(cmd, cmd === 'install' ? { home } : {}) : launcherCmd(cmd, localTtsCfg().model)) } catch (e) { ttsLog(`[само] не получилось: ${e.message}`); setNote(`Сам начать не смог: ${e.message}`) }
      busy.current = false; refresh()
    }
    const plan = autoPlan()
    const r = nextAuto(plan, st)
    if (r.plan !== plan) setAutoPlan(r.plan)
    if (r.cmd) { send(plan.eng, r.cmd, r.home, 'продолжение установки из вкладки'); return }
    if (!plan && mossStale(st) && !redone.current) { redone.current = true; send('moss', 'install', st.moss.home, 'в новой версии программы изменился набор пакетов; данные сохраняются') }
  }, [st, refresh])
  return note
}
