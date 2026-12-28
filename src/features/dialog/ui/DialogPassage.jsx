import { useEffect, useState } from 'react'
import { placeView } from '../places/placeViews.jsx'
import { LESSON_FADE_MS } from './lessonDive.js'
import '../../../styles/dialog-passage.css'

const MIN_MS = { lesson: 950, cafe: 2000 } // сколько «едем» самое малое, даже если всё загружено (полоса заливается за это время, --fill в CSS). Кафе — дольше: владелец 2026-12-25 «переход рваный и слишком быстрый»
const SETTLE_MS = { lesson: 0, cafe: 350 } // то, куда едем, монтируется под ещё непрозрачным экраном; растворение — когда оно встало (иначе монтаж сцены дёргал само растворение)
const OUT_MS = 420

// Переход из чата финала (владелец 2026-12-17: карточек-ссылок в чате нет — выбрал, и сразу едем).
// kind 'lesson' — тёмный экран «Репетиция с Питом» с полосой загрузки; kind 'cafe' — тематический: меловая вывеска места (sign) и два его значка (places/placeViews.jsx), тёплая полоса; дальше сцена кафе (.dlgSceneIn).
// ready — можно ли уже ехать (озвучка загружена): переход ждёт и своё малое время, и ready. onArrive — пора смонтировать то, куда едем (под переходом);
// onEnd — переход растворился, его можно убрать. under — стоит ПОД растворяющейся репетицией: сам не проявляется, а время «едем» отсчитывается после её растворения.
export default function DialogPassage({ kind, title = '', place = 'cafe', sign = '', ready = true, under = false, onArrive, onEnd }) {
  const [min, setMin] = useState(false)
  const [arrived, setArrived] = useState(false)
  const [out, setOut] = useState(false)
  useEffect(() => { const t = setTimeout(() => setMin(true), (MIN_MS[kind] ?? 900) + (under ? LESSON_FADE_MS : 0)); return () => clearTimeout(t) }, [kind, under])
  useEffect(() => {
    if (!min || !ready || arrived) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- смена фазы по таймеру и готовности озвучки
    setArrived(true); onArrive?.()
  }, [min, ready, arrived, onArrive])
  useEffect(() => { if (!arrived) return undefined; const t = setTimeout(() => setOut(true), SETTLE_MS[kind] ?? 0); return () => clearTimeout(t) }, [arrived, kind])
  useEffect(() => { if (!out) return undefined; const t = setTimeout(() => onEnd?.(), OUT_MS); return () => clearTimeout(t) }, [out, onEnd])
  const cafe = kind === 'cafe'
  const [IconA, IconB] = placeView(place).icons
  return (
    <div className={`dlgPass dlgPass--${kind}${under ? ' is-under' : ''}${out ? ' is-out' : ''}`} role="status" data-testid={`dialog-pass-${kind}`}>
      <div className="dlgPassBox">
        {cafe && (
          <div className="dlgPassSign" aria-hidden="true"><span>{sign}</span></div>
        )}
        <p className="dlgPassTitle">{cafe ? title : 'Репетиция с Питом'}</p>
        {cafe && (
          <div className="dlgPassIcons" aria-hidden="true">
            <IconA size={34} strokeWidth={2} className="dlgPassIc dlgPassIc--a" />
            <IconB size={34} strokeWidth={2} className="dlgPassIc dlgPassIc--b" />
          </div>
        )}
        <div className="dlgPassBar"><i /></div>
        <p className="dlgPassNote">{min && !ready ? 'загружаю голоса…' : '\u00a0'}</p>
      </div>
    </div>
  )
}
