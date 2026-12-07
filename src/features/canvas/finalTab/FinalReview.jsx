import { useMemo, useRef, useState } from 'react'
import FinalCanvas from './FinalCanvas.jsx'
import FinalDrill from './FinalDrill.jsx'
import DialogGaps from '../../dialog/review/DialogGaps.jsx'
import { orderTurns, visitPart, toneOf, plainAnswer, turnEvents } from '../../dialog/canvas/finalParts.js'
import { turnTarget } from '../../dialog/engine/dialogHints.js'
import { pitHello } from '../../dialog/dialogDefaults.js'
import { linesOf, asList } from '../../dialog/engine/dialogLines.js'
import '../../../styles/dialog-review.css'

const first = list => linesOf(list)[0] ?? { text: '', ru: '' }
const GAPS_KEY = 'pithy-final-gaps-off'
// Какая нода холста стоит за сообщением Пита: ступень подсказки — своя нода чата, у хода без целевой фразы — одна нода «Пит в мини-чате»
const pitNodeId = (turn, ev) => (!turnTarget(turn) ? `pit:${turn.id}` : `help:${turn.id}:${ev === 'model' ? 3 : ev.slice(4)}`)

// «Разбор» финала — как «Разбор урока»: слева лента сцены, как её увидит ученик (реплики Мии слева, его ответы справа, номера те же, что на холсте), и вторая колонка «Пит»:
// мини-чат идёт параллельно сцене, напротив каждого хода (зона) видно, какую помощь Пит даст на этом участке. В середине — НАСТОЯЩИЙ холст финала (FinalCanvas): нажал на
// сообщение — холст встаёт на его ноду и раскрывает её, править можно прямо в ней. «✎» у сообщения открывает ту же ноду отдельным окном. Справа — чего не хватает (сворачивается).
export default function FinalReview({ dialog, voice, onChange }) {
  const canvas = useRef(null)
  const [sel, setSel] = useState(null) // id ноды выбранного сообщения
  const [gapsOff, setGapsOff] = useState(() => { try { return localStorage.getItem(GAPS_KEY) === '1' } catch { return false } })
  const toggleGaps = () => setGapsOff(v => { try { localStorage.setItem(GAPS_KEY, v ? '0' : '1') } catch { /* нет хранилища */ } return !v })
  const feed = useMemo(() => [1, 2].flatMap(visit => orderTurns(visitPart(dialog, visit)).map(o => ({ ...o, visit }))), [dialog])
  const pick = (o, id) => e => { e.stopPropagation(); setSel(`${o.visit}:${id}`); canvas.current?.show(o.visit, id) }
  const on = (o, id) => (sel === `${o.visit}:${id}` ? ' is-on' : '')
  const pen = (o, id) => <button type="button" className="drvPen" title="Править в отдельном окне" aria-label="Править в отдельном окне" onClick={e => { e.stopPropagation(); setSel(`${o.visit}:${id}`); canvas.current?.edit(o.visit, id) }}>✎</button>

  return (
    <div className={`drv${gapsOff ? ' drv--gapsOff' : ''}`}>
      <div className="drvFeed" data-testid="dialog-review">
        <FinalDrill dialog={dialog} onChange={onChange} />
        <div className="drvRow drvRow--head"><p className="drvColTitle">Сцена: Мия и ученик</p><p className="drvColTitle drvColTitle--pit">Мини-чат Пита (открыт всю сцену)</p></div>
        <div className="drvRow"><div /><div className="drvPit"><p className="drvPitMsg"><i>Пит, в начале сцены</i>{pitHello(dialog)}</p></div></div>
        {feed.map((o, i) => (
          <div key={`${o.visit}:${o.turn.id}`} className="drvRow" data-testid={`review-turn-${o.turn.id}`}>
            {o.visit === 2 && feed[i - 1]?.visit !== 2 && <p className="drvDivider" data-testid="dr-revisit">Второй визит (через два дня)</p>}
            <div className="drvTurn">
            <div className={`drvMsg drvMsg--mia${on(o, `ask:${o.turn.id}`)}`} onClick={pick(o, `ask:${o.turn.id}`)}>{pen(o, `ask:${o.turn.id}`)}<em>#{o.num}</em><span>{first(o.turn.ask).text}</span><small>{first(o.turn.ask).ru}</small></div>
            {(o.turn.intents ?? []).map((it, k) => {
              const id = `say:${o.turn.id}:${it.id}`
              return (
              <div key={it.id} className={`drvAnswer${on(o, id)}`} onClick={pick(o, id)}>
                <div className={`drvMsg drvMsg--me drvTone--${toneOf(it)}`}>{pen(o, id)}<em>#{o.num}.{k + 1}</em><span>{it.ideal ?? (plainAnswer(asList(it.say)[0]) || asList(it.say)[0])}</span></div>
                <div className="drvMsg drvMsg--mia drvMsg--re"><span>{first(it.react).text || '—'}</span><small>{first(it.react).ru}</small></div>
              </div>
              )
            })}
            </div>
            <div className="drvPit" data-testid={`review-pit-${o.turn.id}`}>
              <p className="drvPitTitle">Помощь в ходе #{o.num}</p>
              {turnEvents(o.turn, dialog).filter(e => e.who === 'pit').map(e => {
                const text = e.ev.startsWith('help') && o.turn.hintKinds?.[Number(e.ev.slice(4)) - 1] === 'text'
                const id = pitNodeId(o.turn, e.ev)
                return <p key={e.ev} className={`drvPitMsg${on(o, id)}`} onClick={pick(o, id)}>{pen(o, id)}<i>{e.when} · {e.text ? (text ? 'текст' : 'голосовое') : 'подбадривает'}</i>{e.ru}{e.text && <b>{e.text}</b>}<small>{e.then}</small></p>
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="drvMid"><FinalCanvas ref={canvas} dialog={dialog} onChange={onChange} /></div>
      <div className="drvSide">
        <button type="button" className="drvSideToggle" onClick={toggleGaps} title={gapsOff ? 'Развернуть «Чего не хватает»' : 'Свернуть — холсту больше места'} data-testid="review-gaps-toggle">{gapsOff ? '‹' : 'Свернуть ›'}</button>
        {!gapsOff && <DialogGaps dialog={dialog} voice={voice} />}
      </div>
    </div>
  )
}
