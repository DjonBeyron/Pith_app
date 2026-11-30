// Пара портов «✓ Верно →» / «✗ Неверно →» — общая разметка для table (ручной
// режим) и phrase_assembly: тот же блок дословно повторялся в
// NodeTablePicker.jsx и NodePhraseAssemblyPicker.jsx (см. NodeDistractorList.jsx
// с тем же поводом — оба файла упирались в потолок 400 строк из CLAUDE.md).
// okLabel/errLabel — свои подписи портов.
// triggers + onTriggersChange (необязательно) включают кружок цвета линии.
import { useState } from 'react'
import NodeSelect from './NodeSelect.jsx'
import LinkColorPalette, { LinkColorDot } from './LinkColorPicker.jsx'
import { validColor, setTriggerColor, setAllTriggerColors } from '../../shared/lib/triggerColor.js'
import { linkColor } from './canvasLineStyle.js'

export default function NodeCorrectWrongTriggers({ correctThen, wrongThen, correctKey, wrongKey, onSetTrigger, otherNodes, rowRefs, okLabel = '✓ Верно →', errLabel = '✗ Неверно →', triggers = null, onTriggersChange = null }) {
  const [openKey, setOpenKey] = useState(null)
  const canColor = !!(triggers && onTriggersChange)

  function row(key, label, labelCls, then) {
    const cur = canColor ? triggers.find(t => t.if === key) : null
    const dot = cur && (
      <LinkColorDot
        color={validColor(cur.color) ?? linkColor(key)} manual={!!validColor(cur.color)}
        open={openKey === key} onToggle={() => setOpenKey(k => (k === key ? null : key))}
      />
    )
    return (
      <>
        <div className="nodeWcTriggerRow" ref={el => rowRefs.current.set(key, el)}>
          <span className={'nodeWcTriggerLabel ' + labelCls}>{label}</span>
          <NodeSelect className="nodeWcTriggerSelect" value={then} onChange={e => onSetTrigger(key, e.target.value)} emptyLabel="—" nodes={otherNodes} />
          {dot}
        </div>
        {cur && openKey === key && (
          <LinkColorPalette
            value={validColor(cur.color)}
            onPick={c => onTriggersChange(setTriggerColor(triggers, t => t.if === key, c))}
            onApplyAll={triggers.length > 1 ? c => onTriggersChange(setAllTriggerColors(triggers, c)) : null}
          />
        )}
      </>
    )
  }

  return (
    <div className="nodeWcTriggerWrap">
      {row(correctKey, okLabel, 'nodeWcTriggerLabelOk', correctThen)}
      {row(wrongKey, errLabel, 'nodeWcTriggerLabelErr', wrongThen)}
    </div>
  )
}
