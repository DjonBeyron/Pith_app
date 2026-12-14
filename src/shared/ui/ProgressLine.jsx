import { useEffect, useState } from 'react'
import '../../styles/progress-line.css'

// Честная полоса прогресса длинной работы по счёту шагов (озвучка реплик, шаги установки): «сделано из всего», что делается сейчас, сколько прошло и сколько осталось.
// Остаток считается по среднему времени уже сделанных шагов (пока ни один не сделан — не показывается). Внутри одного шага процентов нет — модель их не сообщает, выдумывать не будем.
export default function ProgressLine({ done, total, text = '', unit = 'реплик', eta = true, stepSec = null }) { // eta={false} — свой остаток не считать (шаги разной длины или остаток сообщает сама работа)
  const [startedAt] = useState(() => Date.now()) // полоса появляется вместе с началом работы — отсчёт от её появления
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const sec = Math.max(0, Math.round((now - startedAt) / 1000))
  const left = eta && done > 0 && done < total ? Math.round((sec / done) * (total - done)) : null
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return (
    <div className="prgLine" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} data-testid="progress-line">
      <div className="prgBar"><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
      <p className="prgText">{done} из {total} {unit} · прошло {mmss(sec)}{left != null ? ` · осталось ≈ ${mmss(left)}` : ''}{text ? ` · сейчас: «${text}»` : ''}{stepSec != null ? ` (этот шаг — ${mmss(stepSec)})` : ''}</p>
    </div>
  )
}
