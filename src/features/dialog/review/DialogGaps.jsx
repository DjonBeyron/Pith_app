import { memo, useMemo } from 'react'
import { npcNames } from '../data/dialogNames.js'
import { buildReview } from './reviewModel.js'

// «Чего не хватает» финалу-диалогу (правая колонка «Разбора»): короткая сводка и списки — замечания проверки, нет перевода, нет картинки хода, не озвучено. Всё на месте — одна зелёная строка.
function DialogGaps({ dialog, voice }) {
  const { gaps, summary } = useMemo(() => buildReview(dialog, voice ?? dialog?.voice ?? {}), [dialog, voice])
  const item = (label, list, fmt, open, count = list.length) => list.length > 0 && (
    <details className="drvGap" open={open}>
      <summary><b>{label}</b> <span className="drvCount">{count}</span></summary>
      <ul>{list.map((g, i) => <li key={i}>{fmt(g)}</li>)}</ul>
    </details>
  )
  return (
    <div className="drvRight" data-testid="review-gaps">
      <p className="drvSum">Ходов {summary.turns} · реплик {summary.lines} · озвучено {summary.voiced}</p>
      {summary.ready ? <p className="drvReady">Всё на месте: переводы, озвучка, картинки, проверка чиста.</p> : <p className="drvNeed">Чего не хватает</p>}
      {item('Замечания проверки', gaps.problems, p => <><b className={p.level === 'error' ? 'drvBad' : 'drvWarn'}>{p.level === 'error' ? 'ошибка' : 'замечание'}</b>: {p.text}</>, true)}
      {item('Нет перевода', gaps.noRu, g => <><i>{g.where}</i>: «{g.text}»</>, true)}
      {item('Нет картинки хода', gaps.noVisual, id => <>ход «{id}»</>, true)}
      {item('Не озвучено', gaps.noVoice, g => <>{g.who === 'pit' ? 'Пит' : npcNames(dialog).name}: «{g.text}»</>, false, summary.noVoice)}
    </div>
  )
}

export default memo(DialogGaps)
