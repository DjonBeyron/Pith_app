import { useEffect, useState } from 'react'
import { Pizza, Coffee } from 'lucide-react'
import '../../../styles/dialog-passage.css'

const MIN_MS = { lesson: 950, cafe: 1500 } // сколько переход виден самое малое (= длительность заливки полосы, см. --fill в CSS)
const OUT_MS = 420

// Переход из чата финала (владелец 2026-12-17: карточек-ссылок в чате нет — выбрал, и сразу едем).
// kind 'lesson' — тёмный экран «Репетиция с Питом» с полосой загрузки; kind 'cafe' — тематический: меловая вывеска MIKAFE, пицца и чашка, тёплая полоса; дальше сцена кафе (.dlgSceneIn).
// ready — можно ли уже ехать (озвучка загружена): переход ждёт и своё малое время, и ready. onArrive — пора показать то, куда едем (под уходящим переходом);
// onEnd — переход растворился, его можно убрать.
export default function DialogPassage({ kind, title = '', ready = true, onArrive, onEnd }) {
  const [min, setMin] = useState(false)
  const [out, setOut] = useState(false)
  useEffect(() => { const t = setTimeout(() => setMin(true), MIN_MS[kind] ?? 900); return () => clearTimeout(t) }, [kind])
  useEffect(() => {
    if (!min || !ready || out) return undefined
    // eslint-disable-next-line react-hooks/set-state-in-effect -- смена фазы по таймеру и готовности озвучки
    setOut(true); onArrive?.()
    return undefined
  }, [min, ready, out, onArrive])
  useEffect(() => { if (!out) return undefined; const t = setTimeout(() => onEnd?.(), OUT_MS); return () => clearTimeout(t) }, [out, onEnd])
  const cafe = kind === 'cafe'
  return (
    <div className={`dlgPass dlgPass--${kind}${out ? ' is-out' : ''}`} role="status" data-testid={`dialog-pass-${kind}`}>
      <div className="dlgPassBox">
        {cafe && (
          <div className="dlgPassSign" aria-hidden="true"><span>MIKAFE</span></div>
        )}
        <p className="dlgPassTitle">{cafe ? title : 'Репетиция с Питом'}</p>
        {cafe && (
          <div className="dlgPassIcons" aria-hidden="true">
            <Pizza size={34} strokeWidth={2} className="dlgPassIc dlgPassIc--a" />
            <Coffee size={34} strokeWidth={2} className="dlgPassIc dlgPassIc--b" />
          </div>
        )}
        <div className="dlgPassBar"><i /></div>
        <p className="dlgPassNote">{min && !ready ? 'загружаю голоса…' : '\u00a0'}</p>
      </div>
    </div>
  )
}
