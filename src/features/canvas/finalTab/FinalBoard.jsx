import { useCallback, useEffect, useRef, useState } from 'react'
import FinalNode from './FinalNode.jsx'
import { clampScale, wheelZoomFactor, zoomAtPoint } from '../canvasZoom.js'

const FAR = 0.42 // мельче этого текст нод не читается: ноды показывают только номер и короткую подпись (как дальний зум холста урока)

const START = { x: 28, y: 70, k: 0.8 }
const ROLE = { warmup: 'разогрев', choice: 'выбор', target: 'целевая фраза', transfer: 'перенос', close: 'прощание' }

// Доска холста финала — ведёт себя как холст урока: тёмное поле в точку, тянется мышью или пальцем за свободное место, колесо меняет масштаб вокруг курсора.
// Рисует рамки ходов с номерами, связи (под нодами) и ноды. Сама ничего не правит: выбор ноды уходит наверх (onSelect), клик по пустому месту снимает выбор.
export default function FinalBoard({ graph, sel, onSelect }) {
  const ref = useRef(null)
  const drag = useRef(null)
  const [view, setView] = useState(START)

  useEffect(() => { // колесо: слушатель не пассивный, иначе страница прокручивалась бы вместе с масштабом
    const el = ref.current
    const onWheel = e => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      setView(v => { const k = clampScale(v.k * wheelZoomFactor(e)); return { ...zoomAtPoint(v, v.k, k, e.clientX - r.left, e.clientY - r.top), k } })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const zoomBy = f => setView(v => { const r = ref.current.getBoundingClientRect(); const k = clampScale(v.k * f); return { ...zoomAtPoint(v, v.k, k, r.width / 2, r.height / 2), k } })
  const fitAll = useCallback(() => {
    const r = ref.current.getBoundingClientRect()
    const { x0, y0, x1, y1 } = graph.bounds
    const k = clampScale(Math.min(1, (r.width - 56) / (x1 - x0), (r.height - 90) / (y1 - y0)))
    setView({ x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: Math.max(28, (r.height - (y1 - y0) * k) / 2) - y0 * k, k })
  }, [graph.bounds])

  const onDown = e => {
    if (e.target.closest('.fcNode, .fcBoardTools')) return
    drag.current = { x: e.clientX, y: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = e => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    drag.current = { x: e.clientX, y: e.clientY, moved: true }
    setView(v => ({ ...v, x: v.x + dx, y: v.y + dy }))
  }
  const onUp = () => { if (drag.current && !drag.current.moved) onSelect(null); drag.current = null }
  const selKey = sel ? (sel.intentId ? `int:${sel.turnId}:${sel.intentId}` : null) : null
  const far = view.k < FAR
  const isOn = n => !!sel && n.turnId === sel.turnId && (n.kind === 'intent' ? n.intentId === sel.intentId : !sel.intentId)

  return (
    <div className={`fcBoard${far ? ' is-far' : ''}`} ref={ref} data-testid="final-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${24 * view.k}px ${24 * view.k}px` }}>
      <div className="fcWorld" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {graph.zones.map(z => (
          <div key={z.key} className={`fcZone${z.lost ? ' is-lost' : ''}${sel?.turnId === z.turnId ? ' is-on' : ''}`} style={{ left: z.x, top: z.y, width: z.w, height: z.h }}>
            <span className="fcZoneTitle">Ход {z.num}{z.label ? ` · ${z.label}` : ''}{ROLE[z.role] ? ` · ${ROLE[z.role]}` : ''}{!far && <i>{z.turnId}</i>}{z.lost && <em>сюда нет связей</em>}</span>
          </div>
        ))}
        <svg className="fcEdges" width="1" height="1" aria-hidden="true">
          {graph.links.map(l => <path key={l.key} className={`fcLink fcEdge--${l.tone}${l.retry ? ' is-retry' : ''}`} d={l.d} />)}
          {graph.edges.filter(e => e.d).map((e, i) => (
            <g key={i} className={`fcEdge fcEdge--${e.tone}${e.from === selKey ? ' is-on' : ''}`}>
              <path d={e.d} /><circle cx={e.x1} cy={e.y1} r="4" />
              <path className="fcArrow" d={`M ${e.x2 - 11} ${e.y2 - 6} L ${e.x2 - 1} ${e.y2} L ${e.x2 - 11} ${e.y2 + 6} Z`} />
            </g>
          ))}
        </svg>
        {graph.nodes.map(n => <FinalNode key={n.key} node={n} far={far} selected={isOn(n)} onSelect={onSelect} />)}
      </div>
      <div className="fcBoardTools">
        <button type="button" onClick={() => zoomBy(1 / 1.2)} aria-label="Мельче">−</button>
        <span>{Math.round(view.k * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.2)} aria-label="Крупнее">+</button>
        <button type="button" onClick={fitAll}>Вся сцена</button>
        <button type="button" onClick={() => setView(START)}>В начало</button>
      </div>
    </div>
  )
}
