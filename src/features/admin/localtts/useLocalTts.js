import { useCallback, useEffect, useRef, useState } from 'react'
import { launcherStatus, listLocalVoices, diagnoseLocal } from '../../../shared/lib/localTts/localTtsControl.js'

// Живое состояние озвучки на ПК для вкладки «Озвучка ПК»: раз в 2 с спрашивает пускатель (жив ли, установлено ли, что с сервером, как идёт установка);
// пока сервер включён — список пресетов голосов и ход «придумать голос». Пускатель молчит — причины «почему нет связи» (diagnoseLocal).
export default function useLocalTts() {
  const [st, setSt] = useState(null)        // ответ пускателя или null
  const [offline, setOffline] = useState(false)
  const [why, setWhy] = useState([])
  const [voices, setVoices] = useState([])
  const [job, setJob] = useState(null)      // «придумать голос» на сервере
  const [make, setMake] = useState(null)    // «голос из записи»: ход создания на сервере (этапы)
  const live = useRef(true)
  const refresh = useCallback(async () => {
    try {
      const s = await launcherStatus()
      if (!live.current) return
      setSt(s); setOffline(false)
      if (s.server === 'on') { const v = await listLocalVoices().catch(() => null); if (v && live.current) { setVoices(v.voices ?? []); setJob(v.job?.state && v.job.state !== 'idle' ? v.job : null); setMake(v.make?.state === 'run' ? v.make : null) } }
    } catch { if (!live.current) return; setSt(null); setOffline(true); diagnoseLocal().then(w => live.current && setWhy(w)) }
  }, [])
  useEffect(() => { live.current = true; const first = setTimeout(refresh, 0); const t = setInterval(refresh, 2000); return () => { live.current = false; clearTimeout(first); clearInterval(t) } }, [refresh])
  return { st, offline, why, voices, job, make, refresh }
}
