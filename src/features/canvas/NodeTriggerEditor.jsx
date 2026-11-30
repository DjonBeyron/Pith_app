import { useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_PLAYED_OFFSET_MS } from '../player/usePlayedOffset.js'
import NodeSelect from './NodeSelect.jsx'
import LinkColorPalette, { LinkColorDot } from './LinkColorPicker.jsx'
import { validColor, setTriggerColor, setAllTriggerColors } from '../../shared/lib/triggerColor.js'
import { linkColor } from './canvasLineStyle.js'

const IF_OPTIONS = [
  { value: 'played',           label: 'Воспроизведено до конца' },
  { value: 'timer',            label: 'Таймер (сек)' },
  { value: 'timer_after_play', label: 'Пауза после воспроизведения' },
  { value: 'photo_shown',      label: 'Фото появилось на экране' },
]

function newTrigger() {
  return { if: 'played', then: null }
}

export default function NodeTriggerEditor({ triggers, nodeId, nodes, onChange, onMeasure }) {
  const thenRefs = useRef([])
  // Строки, где раскрыто поле офсета (по треугольнику) — только вид, не данные
  const [openOffsets, setOpenOffsets] = useState(() => new Set())
  // Строки с раскрытой палитрой цвета линии
  const [openColors, setOpenColors] = useState(() => new Set())

  function toggleColor(i) {
    setOpenColors(prev => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }

  function toggleOffset(i) {
    setOpenOffsets(prev => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }

  // After every render, measure the y-center of each "Тогда" line relative to
  // .canvasNodeWrapper (which is the nearest positioned ancestor / offsetParent).
  // offsetTop is in layout pixels == world coordinates, no scale correction needed.
  useLayoutEffect(() => {
    if (!onMeasure) return
    const offsets = triggers.map((_, i) => {
      const el = thenRefs.current[i]
      if (!el) return 0
      return el.offsetTop + el.offsetHeight / 2
    })
    onMeasure(offsets)
  })

  function add(e) {
    e.stopPropagation()
    onChange([...triggers, newTrigger()])
  }

  function remove(e, i) {
    e.stopPropagation()
    onChange(triggers.filter((_, j) => j !== i))
  }

  function patch(i, diff) {
    onChange(triggers.map((t, j) => j === i ? { ...t, ...diff } : t))
  }

  return (
    <div className="nodeTriggers">
      {triggers.map((t, i) => (
        <div key={i} className="nodeTriggerRow">
          <div className="nodeTriggerLine">
            <span className="nodeTriggerKw">Если</span>
            <select
              className="nodeTriggerSel"
              value={t.if}
              onClick={e => e.stopPropagation()}
              onChange={e => patch(i, { if: e.target.value })}
            >
              {IF_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            {(t.if === 'timer' || t.if === 'timer_after_play') && (
              <input
                className="nodeTriggerMsInput"
                type="number"
                min="0"
                step="1"
                value={Math.round((t.ms ?? 3000) / 1000)}
                onClick={e => e.stopPropagation()}
                onChange={e => patch(i, { ms: Number(e.target.value) * 1000 })}
              />
            )}
            {t.if === 'played' && (
              <>
                <label
                  className="nodeTriggerOffsetChk"
                  title="Офсет: сдвинуть запуск следующей ноды относительно конца медиа"
                  onClick={e => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    checked={t.offsetOn === true}
                    onChange={e => patch(i, {
                      offsetOn: e.target.checked,
                      offsetMs: t.offsetMs ?? DEFAULT_PLAYED_OFFSET_MS,
                    })}
                  />
                </label>
                <button
                  className="nodeTriggerOffsetTgl"
                  title="Значение офсета"
                  onClick={e => { e.stopPropagation(); toggleOffset(i) }}
                >{openOffsets.has(i) ? '▾' : '▸'}</button>
              </>
            )}
          </div>
          {t.if === 'played' && openOffsets.has(i) && (
            <div className="nodeTriggerOffsetRow" onClick={e => e.stopPropagation()}>
              <input
                className="nodeTriggerMsInput"
                type="number"
                step="0.1"
                value={(t.offsetMs ?? DEFAULT_PLAYED_OFFSET_MS) / 1000}
                onChange={e => patch(i, { offsetMs: Math.round(Number(e.target.value) * 1000) })}
              />
              <span className="nodeTriggerOffsetHint">сек: − раньше конца, + пауза после</span>
            </div>
          )}
          <div
            className="nodeTriggerLine"
            ref={el => { thenRefs.current[i] = el }}
          >
            <span className="nodeTriggerKw">Тогда</span>
            <NodeSelect
              className="nodeTriggerSel"
              value={t.then ?? ''}
              onChange={e => patch(i, { then: e.target.value || null })}
              emptyLabel="— не задано —"
              nodes={nodes}
              getLabel={n => `Нода #${n.seq}${n.id === nodeId ? ' (эта нода)' : ''}`}
              getDisabled={n => n.id === nodeId}
            />
            <LinkColorDot
              color={validColor(t.color) ?? linkColor(t.if)} manual={!!validColor(t.color)}
              open={openColors.has(i)} onToggle={() => toggleColor(i)}
            />
            <button className="nodeTriggerDel" onClick={e => remove(e, i)}>×</button>
          </div>
          {openColors.has(i) && (
            <LinkColorPalette
              value={validColor(t.color)}
              onPick={c => onChange(setTriggerColor(triggers, i, c))}
              onApplyAll={triggers.length > 1 ? c => onChange(setAllTriggerColors(triggers, c)) : null}
            />
          )}
        </div>
      ))}
      <button className="nodeTriggerAdd" onClick={add}>+ Триггер</button>
    </div>
  )
}
