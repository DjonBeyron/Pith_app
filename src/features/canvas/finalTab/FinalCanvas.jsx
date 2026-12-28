import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import CanvasBoard from '../CanvasBoard.jsx'
import FinalNodeWindow from './FinalNodeWindow.jsx'
import FinalSceneForm from './FinalSceneForm.jsx'
import FinalPlaceForm from './FinalPlaceForm.jsx'
import { NodeTypeListContext } from '../NodeTypeListContext.js'
import { FINAL_NODE_TYPES } from '../nodeTypes.js'
import { FinalNpcContext } from './FinalNpcContext.js'
import { npcNames } from '../../dialog/data/dialogNames.js'
import { dialogToNodes } from '../../dialog/canvas/finalNodes.js'
import { nodesToDialog } from '../../dialog/canvas/finalNodesCompile.js'
import { visitPart } from '../../dialog/canvas/finalParts.js'
import { addRevisit, removeRevisit } from '../../dialog/canvas/finalEdit.js'
import '../../../styles/canvas/final-canvas.css'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Холст финала-диалога (вкладка «Финал» канваса → «Холст») — это НАСТОЯЩАЯ доска урока (CanvasBoard.jsx) с настоящими нодами: те же три размера, протяжка, порты и связи, меню «+» и выбор типа.
// Чат Пита до сцены — обычные ноды урока (текст, голосовое, видеосообщение, системное); сцена — особые ноды (Мия спрашивает, Ответ ученика, Мия: ответ не по сценарию, Пит в мини-чате,
// Разбор Пита), которые есть только здесь (список типов подменён через NodeTypeListContext). Диалог раскладывается в ноды (finalNodes.js), любая правка на доске собирается обратно
// в диалог (finalNodesCompile.js) и уходит наверх (onChange) — JSON, «Разбор» и озвучка видят её сразу. Диалог сменили снаружи (импорт, образец, «Разбор», «Сцена») — доска собирается заново.
export default function FinalCanvas({ dialog, onChange, ref }) {
  const [visit, setVisit] = useState(1)
  const [side, setSide] = useState(false)
  const [board, setBoard] = useState(() => ({ rev: 0, ...dialogToNodes(dialog, 1) }))
  const last = useRef(dialog)   // диалог, который доска уже знает (свой последний или пришедший снаружи)
  const live = useRef({ nodes: board.nodes, zones: board.zones })
  const rebuild = useCallback((d, v) => { const b = dialogToNodes(d, v); live.current = b; setBoard(prev => ({ rev: prev.rev + 1, ...b })) }, [])
  // Своя же правка возвращается сверху новым объектом (JSON разобран заново) — по содержанию это тот же диалог, доску не пересобираем (иначе терялись бы фокус и вид)
  useEffect(() => { if (dialog === last.current) return; const mine = same(dialog, last.current); last.current = dialog; if (!mine) rebuild(dialog, visit) }, [dialog, visit, rebuild])
  const emit = useCallback(() => {
    const d = nodesToDialog(last.current, visit, live.current.nodes, live.current.zones)
    if (same(d, last.current)) return
    last.current = d
    onChange(d)
  }, [visit, onChange])
  const onNodes = useCallback(nodes => { if (nodes === live.current.nodes) return; live.current = { ...live.current, nodes }; emit() }, [emit])
  // «Разбор»: show ставит доску на ноду и раскрывает её (прежнюю сворачивает обратно), edit — ещё и открывает её правку отдельным окном
  const boardRef = useRef(null)
  const opened = useRef(null)
  const [edit, setEdit] = useState(null) // { node, all } — нода, открытая в отдельном окне, и список нод для её выпадающих «Тогда»
  useImperativeHandle(ref, () => {
    const go = (id, win) => {
      const b = boardRef.current, n = b?.getNodes().find(x => x.id === id)
      if (!n) return
      const prev = opened.current
      if (prev && prev.id !== id) b.updateNode(prev.id, { size: prev.size })
      if (prev?.id !== id) opened.current = { id, size: n.size }
      if (n.size !== 'max') b.updateNode(id, { size: 'max' })
      b.focusNodeTop(id)
      setEdit(win ? { node: n, all: b.getNodes() } : null)
    }
    const at = (v, id, win) => { if (v === visit) return go(id, win); opened.current = null; setVisit(v); rebuild(last.current, v); setTimeout(() => go(id, win), 150) }
    return { show: (v, id) => at(v, id, false), edit: (v, id) => at(v, id, true) }
  }, [visit, rebuild])
  const onZones = useCallback(zones => { if (zones === live.current.zones) return; live.current = { ...live.current, zones }; emit() }, [emit])
  const pickVisit = v => { setVisit(v); rebuild(last.current, v) }
  const outside = d => onChange(d) // правка мимо доски: придёт обратно новым dialog и пересоберёт доску
  const hasSecond = (dialog.revisit?.turns ?? []).length > 0
  const part = visitPart(dialog, visit)

  return (
    <div className="fcWrap" data-testid="final-canvas">
      <div className="fcBar">
        <div className="fcSeg" role="tablist" aria-label="Сценарий">
          <button type="button" role="tab" aria-selected={visit === 1} className={visit === 1 ? 'is-on' : ''} onClick={() => pickVisit(1)}>Первый визит</button>
          <button type="button" role="tab" aria-selected={visit === 2} className={visit === 2 ? 'is-on' : ''} onClick={() => { if (!hasSecond) { const d = addRevisit(dialog); last.current = d; onChange(d) } pickVisit(2) }}>{hasSecond ? 'Второй визит' : '+ Второй визит'}</button>
        </div>
        <button type="button" className="fcBarBtn" onClick={() => setSide(s => !s)}>Сцена: id, фраза, задание, просьба Пита, репетиция</button>
        {visit === 2 && hasSecond && <button type="button" className="fcBarBtn" onClick={() => { if (window.confirm('Удалить второй сценарий целиком?')) { const d = removeRevisit(dialog); last.current = d; onChange(d); pickVisit(1) } }}>Удалить второй сценарий</button>}
        <span className="fcNote">Ноды как в уроке: тяните, сворачивайте «‹», связи тяните от кружка, «+» над нодой добавляет следующую.</span>
      </div>
      <div className="fcBody">
        <FinalNpcContext.Provider value={npcNames(dialog).name}><NodeTypeListContext.Provider value={FINAL_NODE_TYPES}>
          <CanvasBoard ref={boardRef} key={`${visit}:${board.rev}`} initialNodes={board.nodes} initialZones={board.zones} onNodesChange={onNodes} onZonesChange={onZones} emitDelayMs={250} />
        </NodeTypeListContext.Provider></FinalNpcContext.Provider>
        {edit && <FinalNodeWindow key={edit.node.id} node={edit.node} allNodes={edit.all} onUpdate={p => boardRef.current?.updateNode(edit.node.id, p)} onClose={() => setEdit(null)} />}
        {side && (
          <aside className="fcSide" aria-label="Сцена">
            <button type="button" className="fcSideClose" onClick={() => setSide(false)} aria-label="Закрыть">×</button>
            <FinalSceneForm dialog={dialog} visit={visit} brief={part.brief} onChange={outside} />
            <FinalPlaceForm dialog={dialog} onChange={outside} />
          </aside>
        )}
      </div>
    </div>
  )
}
