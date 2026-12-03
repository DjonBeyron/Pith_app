import { useEffect, useState } from 'react'

// Перевод слова Мии по тапу — плашка сверху по центру в стиле перевода слова в ленте (классы .wtLayer / .wtPlate / .wtPath, feed-word-translate.css; владелец 2026-12-03).
// Линия от слова к плашке — ИЗВИЛИСТАЯ (S-образная даже когда слово прямо под плашкой) и с тёмной обводкой: на белом облачке Мии её видно целиком, она не «прерывается».
// tip — { x, y, blockTop, hostW, text } в координатах экрана сцены (считает DialogScreen по рамкам слов облачка) или null. Гаснет сама через 4 с, по тапу на плашку и при смене реплики.
const LIFE_MS = 4000
const OUT_MS = 140
const RISE = 46

/** Кривая с двумя изгибами: из слова уходит вверх и вбок, в плашку входит снизу с другой стороны; минимальный размах — чтобы не вырождалась в прямую */
function wavyPath(x1, y1, x2, y2) {
  const dy = y1 - y2
  const side = x2 >= x1 ? 1 : -1
  const sway = Math.max(22, Math.abs(x2 - x1) * 0.45)
  return `M ${x1} ${y1} C ${x1 - side * sway} ${y1 - dy * 0.45}, ${x2 + side * sway} ${y2 + dy * 0.45}, ${x2} ${y2}`
}

export default function DialogWordTip({ tip, onClose }) {
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    if (!tip) return undefined
    setClosing(false) // eslint-disable-line react-hooks/set-state-in-effect
    const t = setTimeout(() => setClosing(true), LIFE_MS), t2 = setTimeout(onClose, LIFE_MS + OUT_MS)
    return () => { clearTimeout(t); clearTimeout(t2) }
  }, [tip, onClose])
  if (!tip) return null
  const railY = Math.max(56, tip.blockTop - RISE)
  const d = wavyPath(tip.x, tip.y, tip.hostW / 2, railY)
  return (
    <div className={`dlgTip wtLayer${closing ? ' wtLayerClosing' : ''}`} data-testid="dialog-word-tip">
      <svg className="wtSvg" width={tip.hostW} height={Math.max(1, tip.y + 2)}>
        <path className="dlgTipEdge" d={d} pathLength="1" />
        <path className="wtPath" d={d} pathLength="1" />
      </svg>
      <div className="wtPlate" style={{ top: `${railY}px` }} onClick={e => { e.stopPropagation(); onClose() }}>{tip.text}</div>
    </div>
  )
}
