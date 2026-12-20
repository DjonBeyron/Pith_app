import { Languages } from 'lucide-react'
import { keyMask } from './keyPhrase.js'
import { tokenPairs } from './pairColors.js'
import KeyText from './KeyText.jsx'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу), под ней кнопка перевода, ниже — сам перевод; ключевая фраза модуля — особым цветом, слова цветных пар — своими.
// Перевод (владелец 2026-12-20): на самом первом шаге он показан и звучит всегда, потом текст гаснет, а на его месте встаёт кнопка «Раскрыть перевод»; на следующих шагах — иконка-переключатель.
// Открыт (trOpen) — перевод виден под фразой; закрыт — только кнопка. Кнопка стоит в строке фиксированной высоты (.plsnTrRow), перевод — ниже: ничего не прыгает, всё через opacity/transform.
// Быстрая фраза (hidden): ни фразы, ни точек — пусто. old — уезжающая фраза (та же анимация plsnOut, что у .plsnPills--old); enter — приезжает снизу вместе с новыми пилюлями (plsnIn).
export default function LessonTop({ top, keyPhrase = '', old = false, enter = false, trOpen = false, onToggle = null }) {
  const show = top && !top.hidden
  const mask = show ? keyMask(top.tokens, keyPhrase) : []
  const pc = show ? tokenPairs(top.tokens, top.pairs ?? [], keyPhrase) : []
  const pre = !!top?.intro && !top.introEnd // первый шаг: перевод ещё стоит текстом, кнопки нет
  const btn = show && !!top.ruAll && !pre
  const big = !!top?.intro
  const ruOn = !!top?.ru && (trOpen || pre)
  return (
    <div className={`plsnTop${old ? ' plsnTop--old' : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {show && <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnKey' : pc[i] >= 0 ? 'plsnPc' : undefined} data-c={!mask[i] && pc[i] >= 0 ? pc[i] : undefined}>{w} </span>)}</p>}
      {show && !!top.ruAll && (
        <div className="plsnTrRow">
          <button type="button" className={`plsnTrBtn${big ? ' plsnTrBtn--big' : ''}`} data-on={btn ? '' : undefined} data-open={trOpen ? '' : undefined} disabled={!btn || old} tabIndex={btn && !old ? 0 : -1}
            aria-pressed={trOpen} aria-label={trOpen ? 'Скрыть перевод' : 'Раскрыть перевод'} onClick={() => onToggle?.()} data-testid={old ? undefined : 'lesson-tr'}>
            <Languages size={big ? 16 : 18} />{big && <span>{trOpen ? 'Скрыть перевод' : 'Раскрыть перевод'}</span>}
          </button>
        </div>
      )}
      {show && !!top.ruAll && <p className="plsnRu" data-on={ruOn ? '' : undefined} data-pre={pre ? '' : undefined} aria-hidden={!ruOn || undefined}>{top.ru && <KeyText text={top.ru} keyPhrase={keyPhrase} pairs={top.pairs} side={1} />}</p>}
    </div>
  )
}
