import '../../styles/canvas/link-color.css'
import { LINK_PALETTE } from '../../shared/lib/triggerColor.js'

// Кружок цвета линии перехода: тап — раскрыть палитру (сама палитра рисуется
// отдельным рядом ниже, LinkColorPalette: нода обрезает всё, что вылезает
// за границу, поэтому всплывашка не годится). color — текущий цвет линии
// (ручной или по типу условия), manual — задан ли он вручную.
export function LinkColorDot({ color, manual = false, open = false, onToggle }) {
  return (
    <button
      type="button"
      className={'linkClrDot' + (manual ? ' linkClrDotManual' : '') + (open ? ' linkClrDotOpen' : '')}
      style={{ background: color }}
      title="Цвет линии перехода"
      onMouseDown={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); onToggle?.() }}
    />
  )
}

// Ряд готовых цветов + «сбросить»; onApplyAll (если передан) красит все
// переходы ноды цветом этой линии (value; null — сбрасывает у всех)
export default function LinkColorPalette({ value = null, onPick, onApplyAll = null }) {
  const stop = e => e.stopPropagation()
  return (
    <div className="linkClrPalette" onClick={stop} onMouseDown={stop}>
      {LINK_PALETTE.map(c => (
        <button
          key={c} type="button" title={c}
          className={'linkClrSwatch' + (value === c ? ' linkClrSwatchOn' : '')}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
      <button type="button" className="linkClrReset" onClick={() => onPick(null)}>сбросить</button>
      {onApplyAll && (
        <button type="button" className="linkClrAll" onClick={() => onApplyAll(value)}
          title="Покрасить все переходы этой ноды цветом этой линии (без цвета — сбросить у всех)">
          всем веткам
        </button>
      )}
    </div>
  )
}
