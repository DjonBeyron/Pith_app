import { tokenMark, markKey } from './markPlan.js'
import KeyText from './KeyText.jsx'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу), под ней строка перевода — по центру экрана, как и сама фраза.
// Выделено ровно одно слово (marks — план markPlan.js: ключ фразы → [en, ru]; фразы короче трёх слов — без выделения); в переводе — его русское слово приглушённым оттенком.
// Перевод виден, пока он открыт (trOpen); закрыт — строка пуста. Кнопка перевода — отдельный постоянный слой (LessonTrDock.jsx).
// Быстрая фраза (hidden): пусто. old — уезжающая фраза (plsnOut, как у .plsnPills--old), gone — плавно гаснущая в конце шага; enter — приезжает снизу вместе с новыми пилюлями (plsnIn).
export default function LessonTop({ top, marks = null, old = false, gone = false, enter = false, trOpen = false }) {
  const show = top && !top.hidden
  const pair = show ? marks?.get(markKey(top.text)) ?? null : null
  const mask = show ? tokenMark(top.tokens, pair?.[0]) : []
  const tr = show && !!top.ruAll
  const ruOn = !!top?.ru && trOpen
  return (
    <div className={`plsnTop${old ? (gone ? ' plsnTop--gone' : ' plsnTop--old') : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {show && <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnMk' : undefined}>{w} </span>)}</p>}
      {tr && (
        <div className="plsnTrLine">
          <p className="plsnRu" data-on={ruOn ? '' : undefined} aria-hidden={!ruOn || undefined}>{top.ru && <KeyText text={top.ru} mark={pair?.[1]} side={1} />}</p>
        </div>
      )}
    </div>
  )
}
