import { useEffect, useState } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import '../../../styles/dialog-passage.css'

const MIN_MS = { lesson: 950, cafe: 1500 } // сколько переход виден самое малое
const OUT_MS = 420

// Переход из чата финала (владелец 2026-12-17: карточек-ссылок в чате больше нет — выбрал, и сразу едем).
// kind 'lesson' — Пит выскакивает прямо поверх чата, чат растворяется в темноту, из неё проявляется репетиция.
// kind 'cafe' — на весь экран «Отправляемся в Микафе» с короткой полосой загрузки; дальше сцена кафе с лёгким наездом (.dlgSceneIn).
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
  return (
    <div className={`dlgPass dlgPass--${kind}${out ? ' is-out' : ''}`} role="status" data-testid={`dialog-pass-${kind}`}>
      {kind === 'lesson'
        ? <div className="dlgPassPit"><PitAvatar size={104} /></div>
        : (
          <div className="dlgPassBox">
            <p className="dlgPassTitle">{title}</p>
            <div className="dlgPassBar"><i /></div>
            <p className="dlgPassNote">{min && !ready ? 'загружаю голоса…' : '\u00a0'}</p>
          </div>
        )}
    </div>
  )
}
