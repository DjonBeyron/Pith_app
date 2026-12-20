import { Languages } from 'lucide-react'
import { keyMask } from './keyPhrase.js'
import { tokenPairs } from './pairColors.js'
import KeyText from './KeyText.jsx'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу), под ней строка перевода: СЛЕВА маленькая круглая кнопка-переключатель (иконка Languages), правее — сам перевод.
// Ключевая фраза модуля — особым цветом, слова цветных пар — своими (pairColors.js). Перевод виден, пока он открыт (trOpen); закрыт — в строке только иконка.
// trMode (lessonRun.js): 'big' — первые два перевода: под строкой стоит кнопка «Скрыть перевод»; 'morph' — Пит предупреждает о скрытии, большая кнопка уменьшается и улетает к иконке (она проявляется); 'icon' — иконка навсегда.
// Быстрая фраза (hidden): ни фразы, ни точек, ни кнопки — пусто. old — уезжающая фраза (plsnOut, как у .plsnPills--old); enter — приезжает снизу вместе с новыми пилюлями (plsnIn). Всё — opacity/translate/scale.
export default function LessonTop({ top, keyPhrase = '', old = false, enter = false, trOpen = false, trMode = 'icon', onToggle = null }) {
  const show = top && !top.hidden
  const mask = show ? keyMask(top.tokens, keyPhrase) : []
  const pc = show ? tokenPairs(top.tokens, top.pairs ?? [], keyPhrase) : []
  const tr = show && !!top.ruAll
  const big = trMode === 'big'
  const label = trOpen ? 'Скрыть перевод' : 'Раскрыть перевод'
  const ruOn = !!top?.ru && trOpen
  return (
    <div className={`plsnTop${old ? ' plsnTop--old' : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {show && <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnKey' : pc[i] >= 0 ? 'plsnPc' : undefined} data-c={!mask[i] && pc[i] >= 0 ? pc[i] : undefined}>{w} </span>)}</p>}
      {tr && (
        <div className="plsnTrLine">
          <button type="button" className="plsnTrBtn" data-on={big ? undefined : ''} data-open={trOpen ? '' : undefined} disabled={big || old} tabIndex={big || old ? -1 : 0}
            aria-pressed={trOpen} aria-label={label} onClick={() => onToggle?.()} data-testid={old ? undefined : 'lesson-tr'}><Languages size={16} /></button>
          <p className="plsnRu" data-on={ruOn ? '' : undefined} aria-hidden={!ruOn || undefined}>{top.ru && <KeyText text={top.ru} keyPhrase={keyPhrase} pairs={top.pairs} side={1} />}</p>
          <button type="button" className="plsnTrBig" data-on={big ? '' : undefined} disabled={!big || old} tabIndex={big && !old ? 0 : -1} onClick={() => onToggle?.()} data-testid={old ? undefined : 'lesson-tr-big'}><Languages size={15} />{label}</button>
        </div>
      )}
    </div>
  )
}
