import { useLayoutEffect, useRef } from 'react'
import NodeSelect from '../../NodeSelect.jsx'
import { TYPE_SHORT } from '../../nodeTypes.js'
import { OUT_LABEL, out } from '../../../dialog/canvas/finalNodeModel.js'

const title = n => { const d = n.typeData?.[n.type] ?? {}; return d.ideal || d.id || d.title || d.what || (typeof d.content === 'string' ? d.content.slice(0, 24) : '') }

// Выходы ноды сцены: «Если … → Тогда нода #N» — тот же блок, что триггеры ноды урока (те же классы и та же точка выхода связи справа от строки «Тогда»),
// только условие задано типом ноды, а не выбирается. Связь можно выбрать в списке или протянуть мышью от кружка, как в уроке. addKind — кнопка «+» добавляет ещё один такой выход.
export default function DlgTriggers({ node, allNodes, onUpdate, onMeasure, addKind = null, addLabel = '' }) {
  const refs = useRef([])
  const triggers = node.triggers ?? []
  useLayoutEffect(() => { onMeasure?.(triggers.map((_, i) => { const el = refs.current[i]; return el ? el.offsetTop + el.offsetHeight / 2 : 0 })) })
  const set = next => onUpdate({ triggers: next })
  const add = e => { e.stopPropagation(); const at = triggers.findLastIndex(t => t.if === addKind) + 1; set([...triggers.slice(0, at), out(addKind), ...triggers.slice(at)]) }
  return (
    <div className="nodeTriggers">
      {triggers.map((t, i) => (
        <div key={t.id ?? i} className="nodeTriggerRow">
          <div className="nodeTriggerLine"><span className="nodeTriggerKw">Если</span><span className="dlgIf" style={{ color: t.color }}>{OUT_LABEL[t.if] ?? t.if}</span></div>
          <div className="nodeTriggerLine" ref={el => { refs.current[i] = el }}>
            <span className="nodeTriggerKw">Тогда</span>
            <NodeSelect className="nodeTriggerSel" value={t.then ?? ''} onChange={e => set(triggers.map((x, k) => (k === i ? { ...x, then: e.target.value || null } : x)))}
              emptyLabel={t.if === 'dlg_next' ? '— чат после сцены —' : '— не задано —'} nodes={allNodes} getDisabled={n => n.id === node.id}
              getLabel={n => `#${n.seq} ${TYPE_SHORT[n.type] ?? n.type}${title(n) ? ` · ${title(n)}` : ''}`} />
            {t.if === addKind && <button className="nodeTriggerDel" onClick={e => { e.stopPropagation(); set(triggers.filter((_, k) => k !== i)) }} aria-label="Убрать выход">×</button>}
          </div>
        </div>
      ))}
      {addKind && <button className="nodeTriggerAdd" onClick={add}>{addLabel}</button>}
    </div>
  )
}
