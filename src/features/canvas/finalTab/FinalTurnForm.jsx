import { TextField, IdField, LinesField, NextField } from './FinalFields.jsx'
import { hintChunk, turnTarget } from '../../dialog/engine/dialogHints.js'
import { isGoalTurn } from '../../dialog/engine/dialogDirector.js'
import { patchTurn, renameTurn, addTurn, removeTurn, addIntent, setStart } from '../../dialog/canvas/finalEdit.js'

const ROLES = [['warmup', 'разогрев'], ['choice', 'выбор'], ['target', 'целевая фраза'], ['transfer', 'перенос'], ['close', 'прощание']]
const items = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean)

// Боковой редактор хода (синяя нода «Мия спрашивает» и ноды событий под ней): что говорит Мия, что отвечает на тишину и непонятный ответ (каждое поле — своя нода события на холсте),
// что Пит подсказывает в мини-чате по ступеням, картинки хода, куда сцена идёт дальше. Поля показаны по той же лестнице, что у режиссёра: обычный ход — «Мия выбирает сама», ход с целью — варианты и образец.
export default function FinalTurnForm({ dialog, visit, turn, num, turns, isStart, onChange, onSelect }) {
  const set = patch => onChange(patchTurn(dialog, visit, turn.id, patch))
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  const goal = isGoalTurn(turn)
  const hints = [0, 1, 2].map(i => (typeof turn.hints?.[i] === 'string' ? turn.hints[i] : turn.hints?.[i]?.text ?? ''))
  const setHint = (i, v) => { const next = hints.map((h, k) => (k === i ? v : h)); set({ hints: next.some(Boolean) ? next : [] }) }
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
      <LinesField field="rephrase" label="Спросить иначе" hint="Ученик молчит или говорит «sorry?»: Мия спрашивает проще, попытка не тратится" lines={turn.rephrase} onChange={v => set({ rephrase: v })} />
      <LinesField field="reprompt" label="Переспрос" hint="Ответ не понят в первый раз" lines={turn.reprompt} onChange={v => set({ reprompt: v })} />
      {!goal && <LinesField field="pick" label="Мия выбирает сама" hint="Ответ не понят дважды: Мия говорит это и идёт дальше" lines={turn.pick} onChange={v => set({ pick: v })} />}
      {!goal && (
        <label className="fcField"><span>Какой ответ Мия выбирает сама</span>
          <select value={turn.pickIntent ?? ''} onChange={e => set({ pickIntent: e.target.value })}>
            <option value="">первый по списку</option>
            {moving.map(i => <option key={i.id} value={i.id}>{i.id}</option>)}
          </select>
        </label>
      )}
      <LinesField field="choices" label="Мия называет варианты" hint={goal ? 'Ответ не понят дважды' : 'Ученик позвал Пита, а подсказывать нечего: Мия перечисляет, из чего выбрать'} lines={turn.choices} onChange={v => set({ choices: v })} />
      {goal && !turnTarget(turn) && <LinesField field="giveUp" label="Мия идёт дальше" hint="Не вышло три раза, а образца у хода нет" lines={turn.giveUp} onChange={v => set({ giveUp: v })} />}
      {turnTarget(turn) && (
        <div className="fcLines" data-field="hints">
          <div className="fcLinesTop"><span>Подсказки Пита в мини-чате</span></div>
          <p className="fcHint">Три ступени: начало фразы, фраза с пропуском, образец целиком. Пусто — Пит соберёт сам из образцового ответа.</p>
          {hints.map((h, i) => <TextField key={i} label={`Ступень ${i + 1}`} value={h} placeholder={hintChunk({ ...turn, hints: null }, i + 1)} onChange={v => setHint(i, v)} />)}
        </div>
      )}
      <TextField label="Картинка хода: вид" value={turn.visual?.kind} placeholder="menu, sizes, halves, cups, cake, reasons, bill" onChange={v => set({ visual: v ? { kind: v, items: turn.visual?.items ?? [] } : null })} />
      <TextField label="Картинка хода: что показано (через запятую)" value={(turn.visual?.items ?? []).join(', ')} onChange={v => set({ visual: { kind: turn.visual?.kind ?? 'menu', items: items(v) } })} />
      <NextField label="Дальше по умолчанию" value={turn.next} turns={turns.filter(t => t.id !== turn.id)} onChange={v => set({ next: v })} />
      <div className="fcBtns">
        <button type="button" onClick={() => { const r = addIntent(dialog, visit, turn.id); onChange(r.dialog); onSelect({ turnId: turn.id, intentId: r.id }) }}>+ ответ ученика</button>
        <button type="button" onClick={() => { const r = addTurn(dialog, visit, turn.id); onChange(r.dialog); onSelect({ turnId: r.id }) }}>+ ход после этого</button>
        {!isStart && <button type="button" onClick={() => onChange(setStart(dialog, visit, turn.id))}>Сделать первым</button>}
        <button type="button" className="fcDanger" disabled={turns.length < 2} onClick={() => { if (window.confirm(`Удалить ход «${turn.id}»? Стрелки в него перейдут на следующий ход.`)) { onChange(removeTurn(dialog, visit, turn.id)); onSelect(null) } }}>Удалить ход</button>
      </div>
    </div>
  )
}
