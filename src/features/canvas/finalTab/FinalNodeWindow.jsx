import { useState } from 'react'
import { createPortal } from 'react-dom'
import NodeContentEditor from '../NodeContentEditor.jsx'
import { NodeTypeListContext } from '../NodeTypeListContext.js'
import { FINAL_NODE_TYPES, NODE_TYPES } from '../nodeTypes.js'
import { applyNodePatch } from '../nodeGraph.js'
import { useDragWindow } from '../review/useDragWindow.js'

const noop = () => {}
const stop = e => e.stopPropagation()

// Отдельное окно правки ноды в «Разборе» финала — как окно замечания в «Разборе урока»: таскается за шапку, растягивается за угол, положение запоминается.
// Внутри тот же редактор, что в самой ноде на холсте (NodeContentEditor). Правка идёт в ноду доски сразу; своя копия ноды нужна, чтобы набор текста не ждал доску.
export default function FinalNodeWindow({ node, allNodes, onUpdate, onClose }) {
  const [local, setLocal] = useState(node)
  const { boxRef, style, onHeadMouseDown, onBoxMouseDown, reset } = useDragWindow('pithy-final-win:node')
  const update = patch => { setLocal(n => applyNodePatch(n, patch)); onUpdate(patch) }
  const label = [...FINAL_NODE_TYPES, ...NODE_TYPES].find(t => t.value === local.type)?.label ?? local.type
  return createPortal(
    <div className="rvwNtBack" onMouseDown={stop}>
      <div ref={boxRef} style={style} className="rvwNtBox fnWin" data-testid="final-node-window" onMouseDown={e => { e.stopPropagation(); onBoxMouseDown(e) }}>
        <div className="rvwNtHead" title="Тащи за шапку куда угодно; двойной клик — вернуть в центр" onMouseDown={onHeadMouseDown} onDoubleClick={reset}>
          <b>Правка ноды #{node.seq} · {label}</b>
          <button type="button" className="rvwBtn" onClick={onClose}>Закрыть</button>
        </div>
        <NodeTypeListContext.Provider value={FINAL_NODE_TYPES}>
          <NodeContentEditor node={local} onUpdate={update} allNodes={allNodes} onTriggerMeasure={noop} onSignalMeasure={noop} />
        </NodeTypeListContext.Provider>
      </div>
    </div>,
    document.body,
  )
}
