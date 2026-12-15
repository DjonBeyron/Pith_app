import { useCallback, useEffect, useRef, useState } from 'react'
import { listLocalVoices } from '../../../../shared/lib/localTts/localTtsControl.js'
import { listSets, syncMossRoles } from '../../../../shared/lib/localTts/mossControl.js'

// Живое состояние сервера MOSS для подвкладки: пока он работает (on), раз в 2 с — пресеты голосов, ход «голос из записи» (make), наборы фраз и ход разбора записи (cut).
// Состояние установки, сервера и дообучения приходит от пускателя (st.moss в useLocalTts) — здесь только то, что знает сам сервер MOSS.
export default function useMoss(on) {
  const [voices, setVoices] = useState([])
  const [make, setMake] = useState(null)
  const [job, setJob] = useState(null) // ход «придумать голос»
  const [sets, setSets] = useState(null) // null — сервер не спрашивали
  const [cut, setCut] = useState(null)
  const [roles, setRoles] = useState(null) // кто какой голос — как записано на ПК (null — сервер старый или ещё не ответил)
  const [load, setLoad] = useState(null) // догрузка второй модели (у голоса выбрана не та, что запущена)
  const live = useRef(true)
  const refresh = useCallback(async () => {
    if (!on) return
    const [v, d] = await Promise.all([listLocalVoices('moss').catch(() => null), listSets().catch(() => null)])
    if (!live.current) return
    if (v) { setVoices(v.voices ?? []); syncMossRoles(v.roles, v.voices ?? []); setRoles(v.roles ?? null); setMake(v.make?.state === 'run' ? v.make : null); setJob(v.job?.state && v.job.state !== 'idle' ? v.job : null); setLoad(v.load?.state && v.load.state !== 'idle' ? v.load : null) }
    if (d) { setSets(d.sets ?? []); setCut(d.cut?.state && d.cut.state !== 'idle' ? d.cut : null) }
  }, [on])
  useEffect(() => { live.current = true; const first = setTimeout(refresh, 0); const t = setInterval(refresh, 2000); return () => { live.current = false; clearTimeout(first); clearInterval(t) } }, [refresh])
  return { voices, roles, make, job, load, sets, cut, refresh }
}
