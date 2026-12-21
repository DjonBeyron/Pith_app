import { Languages } from 'lucide-react'
import { tokenMark, markKey } from './markPlan.js'
import KeyText from './KeyText.jsx'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу), под ней строка перевода — по центру экрана, как и сама фраза.
// Выделено ровно одно слово (marks — план markPlan.js: ключ фразы → [en, ru]; фразы короче трёх слов — без выделения); в переводе — его русское слово приглушённым оттенком.
// Перевод виден, пока он открыт (trOpen); закрыт — строка пуста. Кнопка перевода — ОДИН элемент .plsnTrMorph (lessonRun.js ведёт trMode): 'none' — её нет; 'appear' — пилюля «Показать перевод» под строкой, пульсирует и пускает волны;
// 'morph' — тот же элемент медленно сужается в кружок и едет на место слева от перевода (clip-path + translate, без кроссфейда); 'icon' — кружок. Нажатие принимает отдельная прозрачная зона .plsnTrHit (38 px).
// Быстрая фраза (hidden): пусто. old — уезжающая фраза (plsnOut, как у .plsnPills--old), gone — плавно гаснущая в конце шага; enter — приезжает снизу вместе с новыми пилюлями (plsnIn).
export default function LessonTop({ top, marks = null, old = false, gone = false, enter = false, trOpen = false, trMode = 'icon', onToggle = null }) {
  const show = top && !top.hidden
  const pair = show ? marks?.get(markKey(top.text)) ?? null : null
  const mask = show ? tokenMark(top.tokens, pair?.[0]) : []
  const tr = show && !!top.ruAll
  const label = trOpen ? 'Скрыть перевод' : 'Показать перевод'
  const ruOn = !!top?.ru && trOpen
  return (
    <div className={`plsnTop${old ? (gone ? ' plsnTop--gone' : ' plsnTop--old') : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {show && <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnMk' : undefined}>{w} </span>)}</p>}
      {tr && (
        <div className="plsnTrLine">
          <p className="plsnRu" data-on={ruOn ? '' : undefined} aria-hidden={!ruOn || undefined}>{top.ru && <KeyText text={top.ru} mark={pair?.[1]} side={1} />}</p>
          <span className="plsnTrMorph" data-m={trMode} data-open={trOpen ? '' : undefined} aria-hidden="true" data-testid={old ? undefined : 'lesson-tr-big'}>
            <i className="plsnTrO" /><i className="plsnTrF" />
            <span className="plsnTrIn"><i><Languages size={14} /></i><b>Показать перевод</b></span>
          </span>
          <button type="button" className="plsnTrHit" disabled={trMode !== 'icon' || old} tabIndex={trMode === 'icon' && !old ? 0 : -1} aria-pressed={trOpen} aria-label={label} onClick={() => onToggle?.()} data-testid={old ? undefined : 'lesson-tr'} />
        </div>
      )}
    </div>
  )
}
