import { useMemo, useState } from 'react'
import FinalTurnForm from './FinalTurnForm.jsx'
import FinalIntentForm from './FinalIntentForm.jsx'
import DialogGaps from '../../dialog/review/DialogGaps.jsx'
import { orderTurns, visitPart, toneOf, plainAnswer } from '../../dialog/canvas/finalGraph.js'
import { linesOf, asList } from '../../dialog/engine/dialogLines.js'
import '../../../styles/dialog-review.css'

const first = list => linesOf(list)[0] ?? { text: '', ru: '' }

// «Разбор» финала — как «Разбор урока»: слева лента сцены, как её увидит ученик (реплики Мии слева, его ответы справа, номера те же, что на холсте), в середине — правка того,
// на что нажали (те же формы, что на холсте), справа — чего не хватает. Ничего лишнего: всё остальное видно в форме выбранной реплики.
export default function FinalReview({ dialog, voice, onChange }) {
  const [sel, setSel] = useState(null) // { visit, turnId, intentId|null }
  const feed = useMemo(() => [1, 2].flatMap(visit => orderTurns(visitPart(dialog, visit)).map(o => ({ ...o, visit }))), [dialog])
  const visit = sel?.visit ?? 1
  const part = visitPart(dialog, visit)
  const turn = sel ? part.turns.find(t => t.id === sel.turnId) ?? null : null
  const intent = turn && sel.intentId ? turn.intents?.find(i => i.id === sel.intentId) ?? null : null
  const pick = (o, intentId = null) => e => { e.stopPropagation(); setSel({ visit: o.visit, turnId: o.turn.id, intentId }) }
  const isOn = (o, intentId = null) => sel?.visit === o.visit && sel.turnId === o.turn.id && (sel.intentId ?? null) === intentId
  const onSelect = s => setSel(s ? { visit, ...s } : null)

  return (
    <div className="drv">
      <div className="drvFeed" data-testid="dialog-review">
        {feed.map((o, i) => (
          <div key={`${o.visit}:${o.turn.id}`} className="drvTurn" data-testid={`review-turn-${o.turn.id}`}>
            {o.visit === 2 && feed[i - 1]?.visit !== 2 && <p className="drvDivider" data-testid="dr-revisit">Второй визит (через два дня)</p>}
            <div className={`drvMsg drvMsg--mia${isOn(o) ? ' is-on' : ''}`} onClick={pick(o)}><em>#{o.num}</em><span>{first(o.turn.ask).text}</span><small>{first(o.turn.ask).ru}</small></div>
            {(o.turn.intents ?? []).map((it, k) => (
              <div key={it.id} className={`drvAnswer${isOn(o, it.id) ? ' is-on' : ''}`} onClick={pick(o, it.id)}>
                <div className={`drvMsg drvMsg--me drvTone--${toneOf(it)}`}><em>#{o.num}.{k + 1}</em><span>{it.ideal ?? (plainAnswer(asList(it.say)[0]) || asList(it.say)[0])}</span></div>
                <div className="drvMsg drvMsg--mia drvMsg--re"><span>{first(it.react).text || '—'}</span><small>{first(it.react).ru}</small></div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="drvMid">
        {intent ? <FinalIntentForm dialog={dialog} visit={visit} turn={turn} intent={intent} turns={part.turns} onChange={onChange} onSelect={onSelect} />
          : turn ? <FinalTurnForm dialog={dialog} visit={visit} turn={turn} num={feed.find(o => o.visit === visit && o.turn.id === turn.id)?.num} turns={part.turns} isStart={part.start === turn.id} onChange={onChange} onSelect={onSelect} />
            : <p className="drvEmpty">Нажмите на реплику в ленте — здесь откроется её правка.</p>}
      </div>
      <DialogGaps dialog={dialog} voice={voice} />
    </div>
  )
}
