import { Languages } from 'lucide-react'
import { tokenMark, markKey } from './markPlan.js'
import KeyText from './KeyText.jsx'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу), под ней строка перевода: СЛЕВА маленький кружок-переключатель (иконка Languages), правее — сам перевод.
// Выделено ровно одно слово фразы (marks — план markPlan.js: ключ фразы → [en, ru]); в переводе — его русское слово приглушённым оттенком. Перевод виден, пока он открыт (trOpen); закрыт — в строке только кружок.
// trMode (lessonRun.js): 'none' — первые два перевода: кнопки нет; 'appear' — кнопка «Показать перевод» появляется и пульсирует; 'morph' — медленно превращается в кружок и улетает на место; 'icon' — кружок навсегда.
// Быстрая фраза (hidden): ни фразы, ни точек, ни кнопки — пусто. old — уезжающая фраза (plsnOut, как у .plsnPills--old); enter — приезжает снизу вместе с новыми пилюлями (plsnIn). Всё — opacity/translate/scale.
export default function LessonTop({ top, marks = null, old = false, enter = false, trOpen = false, trMode = 'icon', onToggle = null }) {
  const show = top && !top.hidden
  const pair = show ? marks?.get(markKey(top.text)) ?? null : null
  const mask = show ? tokenMark(top.tokens, pair?.[0]) : []
  const tr = show && !!top.ruAll
  const label = trOpen ? 'Скрыть перевод' : 'Показать перевод'
  const ruOn = !!top?.ru && trOpen
  const iconOn = trMode === 'morph' || trMode === 'icon'
  return (
    <div className={`plsnTop${old ? ' plsnTop--old' : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {show && <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnMk' : undefined}>{w} </span>)}</p>}
      {tr && (
        <div className="plsnTrLine">
          <button type="button" className="plsnTrBtn" data-on={iconOn ? '' : undefined} data-open={trOpen ? '' : undefined} disabled={trMode !== 'icon' || old} tabIndex={trMode === 'icon' && !old ? 0 : -1}
            aria-pressed={trOpen} aria-label={label} onClick={() => onToggle?.()} data-testid={old ? undefined : 'lesson-tr'}><Languages size={14} /></button>
          <p className="plsnRu" data-on={ruOn ? '' : undefined} aria-hidden={!ruOn || undefined}>{top.ru && <KeyText text={top.ru} mark={pair?.[1]} side={1} />}</p>
          <span className="plsnTrBig" data-m={trMode} aria-hidden="true" data-testid={old ? undefined : 'lesson-tr-big'}><Languages size={15} />Показать перевод</span>
        </div>
      )}
    </div>
  )
}
