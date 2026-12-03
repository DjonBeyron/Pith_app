import { TextField, IdField, LinesField, NextField } from './FinalFields.jsx'
import { patchTurn, renameTurn, addTurn, removeTurn, addIntent, setStart } from '../../dialog/canvas/finalEdit.js'

const ROLES = [['warmup', 'разогрев'], ['choice', 'выбор'], ['target', 'целевая фраза'], ['transfer', 'перенос'], ['close', 'прощание']]
const items = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean)

// Боковой редактор хода (синяя нода «Мия спрашивает» и красная «События»; события расписаны внизу — что произойдёт при тишине, непонятном ответе, просьбе о помощи): что говорит Мия, чем переспрашивает, что выбирает сама, картинки хода, куда сцена идёт дальше.
export default function FinalTurnForm({ dialog, visit, turn, num, events = [], turns, isStart, onChange, onSelect }) {
  const set = patch => onChange(patchTurn(dialog, visit, turn.id, patch))
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  return (
    <div className="fcForm">
      <h4>Ход {num}: Мия спрашивает</h4>
      <IdField label="Имя хода (латиницей)" value={turn.id} onCommit={id => { const d = renameTurn(dialog, visit, turn.id, id); onChange(d); if (d !== dialog) onSelect({ turnId: id }) }} />
      <TextField label="Как Пит называет ход в разборе" value={turn.label} placeholder="про размер" onChange={v => set({ label: v })} />
      <label className="fcField"><span>Роль хода</span>
        <select value={turn.role ?? ''} onChange={e => set({ role: e.target.value })}>
          <option value="">—</option>
          {ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
      <LinesField label="Вопрос Мии" lines={turn.ask} onChange={v => set({ ask: v })} />
      <LinesField label="Спросить иначе" hint="Когда ученик молчит или говорит «sorry?»" lines={turn.rephrase} onChange={v => set({ rephrase: v })} />
      <LinesField label="Переспрос" hint="Когда ответ не понят в первый раз" lines={turn.reprompt} onChange={v => set({ reprompt: v })} />
      <LinesField label="Мия выбирает сама" hint="Обычный ход, ответ не понят дважды: Мия говорит это и идёт дальше" lines={turn.pick} onChange={v => set({ pick: v })} />
      <label className="fcField"><span>Какой ответ Мия выбирает сама</span>
        <select value={turn.pickIntent ?? ''} onChange={e => set({ pickIntent: e.target.value })}>
          <option value="">первый по списку</option>
          {moving.map(i => <option key={i.id} value={i.id}>{i.id}</option>)}
        </select>
      </label>
      <TextField label="Картинка хода: вид" value={turn.visual?.kind} placeholder="menu, sizes, halves, cups, cake, reasons, bill" onChange={v => set({ visual: v ? { kind: v, items: turn.visual?.items ?? [] } : null })} />
      <TextField label="Картинка хода: что показано (через запятую)" value={(turn.visual?.items ?? []).join(', ')} onChange={v => set({ visual: { kind: turn.visual?.kind ?? 'menu', items: items(v) } })} />
      <NextField label="Дальше по умолчанию" value={turn.next} turns={turns.filter(t => t.id !== turn.id)} onChange={v => set({ next: v })} />
      <div className="fcEvents">
        <b>События: если ответ не по сценарию</b>
        {events.map(e => <p key={e.name}><i>{e.name}.</i> {e.text}</p>)}
      </div>
      <div className="fcBtns">
        <button type="button" onClick={() => { const r = addIntent(dialog, visit, turn.id); onChange(r.dialog); onSelect({ turnId: turn.id, intentId: r.id }) }}>+ ответ ученика</button>
        <button type="button" onClick={() => { const r = addTurn(dialog, visit, turn.id); onChange(r.dialog); onSelect({ turnId: r.id }) }}>+ ход после этого</button>
        {!isStart && <button type="button" onClick={() => onChange(setStart(dialog, visit, turn.id))}>Сделать первым</button>}
        <button type="button" className="fcDanger" disabled={turns.length < 2} onClick={() => { if (window.confirm(`Удалить ход «${turn.id}»? Стрелки в него перейдут на следующий ход.`)) { onChange(removeTurn(dialog, visit, turn.id)); onSelect(null) } }}>Удалить ход</button>
      </div>
    </div>
  )
}
