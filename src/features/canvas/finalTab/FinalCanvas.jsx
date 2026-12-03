import { useMemo, useState } from 'react'
import FinalNode from './FinalNode.jsx'
import FinalTurnForm from './FinalTurnForm.jsx'
import FinalIntentForm from './FinalIntentForm.jsx'
import { TextField } from './FinalFields.jsx'
import { buildFinalGraph, visitPart } from '../../dialog/canvas/finalGraph.js'
import { addRevisit, removeRevisit, patchMeta, addTurn } from '../../dialog/canvas/finalEdit.js'
import '../../../styles/canvas/final-canvas.css'

const ZOOMS = [1, 0.75, 0.5]
const LEGEND = [['ask', 'Мия спрашивает'], ['green', 'обычный ответ'], ['gold', 'целевая фраза'], ['violet', 'перенос'], ['yellow', 'возврат'], ['events', 'события']]

// Холст финала-диалога (вкладка «Финал» канваса): ноды и стрелки из JSON диалога (dialog/canvas/finalGraph.js), правка выбранной ноды справа (dialog/canvas/finalEdit.js).
// Переключатель «Первый визит / Второй визит» показывает второй сценарий той же сцены (dialog.revisit). Любая правка сразу уходит наверх новым диалогом (onChange) — JSON, разбор и озвучка видят её тут же.
export default function FinalCanvas({ dialog, voice, onChange }) {
  const [visit, setVisit] = useState(1)
  const [sel, setSel] = useState(null) // { turnId, intentId|null }
  const [zoom, setZoom] = useState(1)
  const part = useMemo(() => visitPart(dialog, visit), [dialog, visit])
  const graph = useMemo(() => buildFinalGraph(dialog, visit, voice), [dialog, visit, voice])
  const turn = sel ? part.turns.find(t => t.id === sel.turnId) ?? null : null
  const intent = turn && sel.intentId ? turn.intents?.find(i => i.id === sel.intentId) ?? null : null
  const hasSecond = (dialog.revisit?.turns ?? []).length > 0
  const pickVisit = v => { setVisit(v); setSel(null) }
  const isOn = n => !!sel && n.turnId === sel.turnId && (n.kind === 'intent' ? n.intentId === sel.intentId : !sel.intentId)

  return (
    <div className="fcWrap">
      <div className="fcBar">
        <div className="fcSeg" role="tablist" aria-label="Сценарий">
          <button type="button" role="tab" aria-selected={visit === 1} className={visit === 1 ? 'is-on' : ''} onClick={() => pickVisit(1)}>Первый визит</button>
          <button type="button" role="tab" aria-selected={visit === 2} className={visit === 2 ? 'is-on' : ''} onClick={() => { if (!hasSecond) onChange(addRevisit(dialog)); pickVisit(2) }}>{hasSecond ? 'Второй визит' : '+ Второй визит'}</button>
        </div>
        {visit === 2 && hasSecond && <button type="button" className="fcBarBtn" onClick={() => { if (window.confirm('Удалить второй сценарий целиком?')) { onChange(removeRevisit(dialog)); pickVisit(1) } }}>Удалить второй сценарий</button>}
        {!part.turns.length && <button type="button" className="fcBarBtn" onClick={() => onChange(addTurn(dialog, visit, null).dialog)}>+ первый ход</button>}
        <div className="fcLegend" aria-hidden="true">{LEGEND.map(([k, t]) => <span key={k} className={`fcDot fcDot--${k}`}>{t}</span>)}</div>
        <div className="fcSeg" aria-label="Масштаб">{ZOOMS.map(z => <button type="button" key={z} className={zoom === z ? 'is-on' : ''} onClick={() => setZoom(z)}>{z * 100}%</button>)}</div>
      </div>
      <div className="fcBody">
        <div className="fcBoard" data-testid="final-canvas">
          <div className="fcStage" style={{ width: graph.width * zoom, height: graph.height * zoom }}>
            <div className="fcScale" style={{ width: graph.width, height: graph.height, transform: `scale(${zoom})` }}>
              <svg className="fcEdges" width={graph.width} height={graph.height} aria-hidden="true">
                {graph.edges.filter(e => e.d).map((e, i) => (
                  <g key={i} className={`fcEdge fcEdge--${e.tone}${sel && e.from === `int:${sel.turnId}:${sel.intentId}` ? ' is-on' : ''}`}>
                    <path d={e.d} />
                    <path className="fcArrow" d={`M ${e.ax - 5} ${e.ay - 7} L ${e.ax} ${e.ay} L ${e.ax + 5} ${e.ay - 7}`} />
                  </g>
                ))}
              </svg>
              {graph.nodes.map(n => <FinalNode key={n.key} node={n} selected={isOn(n)} onSelect={setSel} />)}
            </div>
          </div>
        </div>
        <aside className="fcSide" aria-label="Правка выбранной ноды">
          {intent ? <FinalIntentForm dialog={dialog} visit={visit} turn={turn} intent={intent} turns={part.turns} onChange={onChange} onSelect={setSel} />
            : turn ? <FinalTurnForm dialog={dialog} visit={visit} turn={turn} turns={part.turns} isStart={part.start === turn.id} onChange={onChange} onSelect={setSel} />
              : (
                <div className="fcForm">
                  <h4>Сцена</h4>
                  <p className="fcHint">Нажмите на ноду, чтобы править её. Здесь — общее для сцены.</p>
                  <TextField label="Название" value={dialog.title} onChange={v => onChange(patchMeta(dialog, visit, { title: v }))} />
                  <TextField label="Целевая фраза" value={dialog.target?.phrase} onChange={v => onChange(patchMeta(dialog, visit, { phrase: v }))} />
                  <TextField label="Перевод фразы" value={dialog.target?.ru} onChange={v => onChange(patchMeta(dialog, visit, { ru: v }))} />
                  <TextField area label={visit === 2 ? 'Задание второго визита (Пит говорит перед сценой)' : 'Задание (Пит говорит перед сценой)'} value={part.brief} onChange={v => onChange(patchMeta(dialog, visit, { brief: v }))} />
                </div>
              )}
        </aside>
      </div>
    </div>
  )
}
