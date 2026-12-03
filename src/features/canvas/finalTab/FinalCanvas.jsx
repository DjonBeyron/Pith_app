import { useEffect, useMemo, useRef, useState } from 'react'
import FinalBoard from './FinalBoard.jsx'
import FinalTurnForm from './FinalTurnForm.jsx'
import FinalIntentForm from './FinalIntentForm.jsx'
import { ChatForm, GoForm, PitForm, OutroForm } from './FinalChatForms.jsx'
import { TextField } from './FinalFields.jsx'
import { buildFinalGraph } from '../../dialog/canvas/finalGraph.js'
import { visitPart } from '../../dialog/canvas/finalParts.js'
import { addRevisit, removeRevisit, patchMeta, addTurn } from '../../dialog/canvas/finalEdit.js'
import '../../../styles/canvas/final-canvas.css'

const LEGEND = [['chat', 'чат с Питом'], ['ask', 'Мия спрашивает'], ['green', 'ответ ученика'], ['gold', 'целевая фраза'], ['violet', 'перенос'], ['yellow', 'возврат'], ['red', 'Мия, если ответ не по сценарию'], ['teal', 'мини-чат Пита']]

// Холст финала-диалога (вкладка «Финал» канваса → «Холст»): доска на всю вкладку (FinalBoard.jsx) показывает финал целиком — чат с Питом до кафе, переход, сцену с событиями и мини-чатом Пита,
// чат после кафе. Сверху — переключатель сценариев «Первый визит / Второй визит» и легенда цветов, справа выезжает правка выбранной ноды (какой — решает нода: node.sel) или «Сцена» (общее).
// Нода события открывает форму хода или ответа и прокручивает её к своему полю. Любая правка сразу уходит наверх новым диалогом (onChange) — JSON, разбор и озвучка видят её тут же.
export default function FinalCanvas({ dialog, voice, onChange }) {
  const [visit, setVisit] = useState(1)
  const [sel, setSel] = useState(null) // { key, turnId, intentId?, field? } | { key, chat: i } | { key, go } | { key, hello } | { key, outro } | { scene: true } | null
  const side = useRef(null)
  const part = useMemo(() => visitPart(dialog, visit), [dialog, visit])
  const graph = useMemo(() => buildFinalGraph(dialog, visit, voice), [dialog, visit, voice])
  const turn = sel?.turnId ? part.turns.find(t => t.id === sel.turnId) ?? null : null
  const intent = turn && sel.intentId ? turn.intents?.find(i => i.id === sel.intentId) ?? null : null
  const hasSecond = (dialog.revisit?.turns ?? []).length > 0
  const pickVisit = v => { setVisit(v); setSel(null) }
  const open = turn || sel?.scene || sel?.chat != null || sel?.go || sel?.hello || sel?.outro
  useEffect(() => { // нода события: правка открывается на её поле
    const el = sel?.field && side.current?.querySelector(`[data-field="${sel.field}"]`)
    if (el) el.scrollIntoView({ block: 'start' }); else if (side.current) side.current.scrollTop = 0
  }, [sel?.key, sel?.field])
  const num = turn ? graph.zones.find(z => z.turnId === turn.id)?.num : null

  return (
    <div className="fcWrap">
      <div className="fcBar">
        <div className="fcSeg" role="tablist" aria-label="Сценарий">
          <button type="button" role="tab" aria-selected={visit === 1} className={visit === 1 ? 'is-on' : ''} onClick={() => pickVisit(1)}>Первый визит</button>
          <button type="button" role="tab" aria-selected={visit === 2} className={visit === 2 ? 'is-on' : ''} onClick={() => { if (!hasSecond) onChange(addRevisit(dialog)); pickVisit(2) }}>{hasSecond ? 'Второй визит' : '+ Второй визит'}</button>
        </div>
        <button type="button" className="fcBarBtn" onClick={() => setSel({ scene: true })}>Сцена: фраза и задание</button>
        {visit === 2 && hasSecond && <button type="button" className="fcBarBtn" onClick={() => { if (window.confirm('Удалить второй сценарий целиком?')) { onChange(removeRevisit(dialog)); pickVisit(1) } }}>Удалить второй сценарий</button>}
        {!part.turns.length && <button type="button" className="fcBarBtn" onClick={() => onChange(addTurn(dialog, visit, null).dialog)}>+ первый ход</button>}
        <div className="fcLegend" aria-hidden="true">{LEGEND.map(([k, t]) => <span key={k} className={`fcDot fcDot--${k}`}>{t}</span>)}</div>
      </div>
      <div className="fcBody">
        <FinalBoard key={visit} graph={graph} sel={sel} onSelect={setSel} />
        {open && (
          <aside className="fcSide" ref={side} aria-label="Правка выбранной ноды">
            <button type="button" className="fcSideClose" onClick={() => setSel(null)} aria-label="Закрыть правку">×</button>
            {intent ? <FinalIntentForm dialog={dialog} visit={visit} turn={turn} intent={intent} turns={part.turns} onChange={onChange} onSelect={setSel} />
              : sel.chat != null ? <ChatForm dialog={dialog} visit={visit} index={sel.chat} onChange={onChange} onSelect={setSel} />
              : sel.go ? <GoForm dialog={dialog} visit={visit} onChange={onChange} />
              : sel.hello ? <PitForm dialog={dialog} onChange={onChange} />
              : sel.outro ? <OutroForm dialog={dialog} outroKey={sel.outro} onChange={onChange} />
              : turn ? <FinalTurnForm dialog={dialog} visit={visit} turn={turn} num={num} turns={part.turns} isStart={part.start === turn.id} onChange={onChange} onSelect={setSel} />
                : (
                  <div className="fcForm">
                    <h4>Сцена</h4>
                    <TextField label="Название" value={dialog.title} onChange={v => onChange(patchMeta(dialog, visit, { title: v }))} />
                    <TextField label="Целевая фраза" value={dialog.target?.phrase} onChange={v => onChange(patchMeta(dialog, visit, { phrase: v }))} />
                    <TextField label="Перевод фразы" value={dialog.target?.ru} onChange={v => onChange(patchMeta(dialog, visit, { ru: v }))} />
                    <TextField area label={visit === 2 ? 'Задание второго визита (Пит говорит перед сценой)' : 'Задание (Пит говорит перед сценой)'} value={part.brief} onChange={v => onChange(patchMeta(dialog, visit, { brief: v }))} />
                  </div>
                )}
          </aside>
        )}
      </div>
    </div>
  )
}
