import { useMemo, useRef, useState } from 'react'
import FinalCanvas from './FinalCanvas.jsx'
import { MiaLines, Options } from './ReviewStep.jsx'
import FinalNotes from './FinalNotes.jsx'
import { useFinalNotes } from './useFinalNotes.js'
import DialogGaps from '../../dialog/review/DialogGaps.jsx'
import { orderTurns, visitPart } from '../../dialog/canvas/finalParts.js'
import { buildPath, pickChoice, visitAsDialog } from '../../dialog/review/reviewPath.js'
import '../../../styles/dialog-review.css'

const GAPS_KEY = 'pithy-final-gaps-off'
// «Разбор» финала — как «Разбор урока»: слева сцена, которую проигрывает настоящий движок. На каждом ходе вопрос Мии и ряд вариантов ответа ученика; выбрал вариант — лента ниже перестраивается (реакция Мии, возвраты
// «Why not?», обязательные ходы, молчание, непонятное). Номера ходов те же, что на холсте. В середине — НАСТОЯЩИЙ холст финала (FinalCanvas): нажал на реплику — холст встаёт на её ноду, «✎» открывает её окном. Справа — чего не хватает.
export default function FinalReview({ dialog, voice, onChange }) {
  const canvas = useRef(null)
  const [sel, setSel] = useState(null) // «визит:id ноды» выбранного сообщения
  const [choices, setChoices] = useState({ 1: {}, 2: {} }) // выбор владельца по визитам: шаг → ключ варианта
  const store = useFinalNotes(dialog?.id) // замечания владельца к репликам (как в «Разборе урока»): копятся и уходят в GitHub — «читай лог»
  const [noteAt, setNoteAt] = useState(null), [notesOpen, setNotesOpen] = useState(false)
  const [gapsOff, setGapsOff] = useState(() => { try { return localStorage.getItem(GAPS_KEY) === '1' } catch { return false } })
  const toggleGaps = () => setGapsOff(v => { try { localStorage.setItem(GAPS_KEY, v ? '0' : '1') } catch { /* нет хранилища */ } return !v })
  const visits = useMemo(() => [1, 2].map(visit => {
    const part = visitPart(dialog, visit)
    const d = visit === 1 ? { ...dialog, start: part.start, turns: part.turns } : visitAsDialog(dialog, part)
    return d ? { visit, num: new Map(orderTurns(part).map(o => [o.turn.id, o.num])), path: buildPath(d, choices[visit]) } : null
  }).filter(Boolean), [dialog, choices])

  const show = visit => id => { setSel(`${visit}:${id}`); canvas.current?.show(visit, id) }
  const edit = visit => id => { setSel(`${visit}:${id}`); canvas.current?.edit(visit, id) }
  const on = visit => id => (sel === `${visit}:${id}` ? ' is-on' : '')
  const say = turnId => o => `say:${turnId}:${o.intentId}`
  const pick = (visit, i, turnId) => o => { setChoices(c => ({ ...c, [visit]: pickChoice(c[visit], i, o.key) })); if (o.intentId) show(visit)(say(turnId)(o)) }

  return (
    <div className={`drv${gapsOff ? ' drv--gapsOff' : ''}`}>
      <div className="drvFeed" data-testid="dialog-review">
        <div className="drvRow drvRow--head">
          <p className="drvColTitle">Сцена: Мия и ученик</p>
          <button type="button" className={`drvReset${store.notes.length ? ' has-note' : ''}`} data-testid="review-notes" onClick={() => setNotesOpen(true)}>💬 Замечания ({store.notes.length})</button>
          <button type="button" className="drvReset" data-testid="review-reset" onClick={() => setChoices({ 1: {}, 2: {} })}>↺ Сбросить выбор</button>
        </div>
        {visits.map(({ visit, num, path }) => (
          <div key={visit} className="drvRow">
            {visit === 2 && <p className="drvDivider" data-testid="dr-revisit">Второй визит (через два дня)</p>}
            {path.steps.map((s, i) => {
              const prev = path.steps[i - 1]
              const prevOpt = prev?.options.find(o => o.key === prev.chosen)
              const reactId = prevOpt?.intentId ? say(prev.turnId)(prevOpt) : null
              const ask = `ask:${s.turnId}`
              const note = at => setNoteAt({ ...at, visit, turn: at.who === 'mia' && at.kind !== 'ask' && prev ? prev.turnId : s.turnId, path: path.steps.slice(0, i).map(x => x.options.find(o => o.key === x.chosen)?.text ?? '') })
              return (
                <div key={i} className="drvTurn" data-testid={`review-turn-${s.turnId}`}>
                  <MiaLines lines={s.mia} num={num.get(s.turnId)} askId={ask} reactId={reactId} on={on(visit)} onShow={show(visit)} onEdit={edit(visit)} onNote={note} noted={store.has} />
                  <Options step={s} on={on(visit)} say={say(s.turnId)} onEdit={edit(visit)} onPick={pick(visit, i, s.turnId)} onNote={note} noted={store.has} />
                </div>
              )
            })}
            {path.tail.length > 0 && <div className="drvTurn"><MiaLines lines={path.tail} reactId={(() => { const l = path.steps.at(-1); const o = l?.options.find(x => x.key === l.chosen); return o?.intentId ? say(l.turnId)(o) : null })()} askId={null} on={on(visit)} onShow={show(visit)} /></div>}
            <p className={`drvEnd drvEnd--${path.end}`}>{path.end === 'done' ? 'конец сцены' : 'дальше сцена не идёт (обязательный ход)'}</p>
          </div>
        ))}
      </div>
      <FinalNotes dialog={dialog} store={store} at={noteAt} onAt={setNoteAt} open={notesOpen} onOpen={setNotesOpen} onChange={onChange} />
      <div className="drvMid"><FinalCanvas ref={canvas} dialog={dialog} onChange={onChange} /></div>
      <div className="drvSide">
        <button type="button" className="drvSideToggle" onClick={toggleGaps} title={gapsOff ? 'Развернуть «Чего не хватает»' : 'Свернуть — холсту больше места'} data-testid="review-gaps-toggle">{gapsOff ? '‹' : 'Свернуть ›'}</button>
        {!gapsOff && <DialogGaps dialog={dialog} voice={voice} />}
      </div>
    </div>
  )
}
