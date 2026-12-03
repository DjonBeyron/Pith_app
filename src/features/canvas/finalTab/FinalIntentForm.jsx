import { TextField, IdField, LinesField, NextField } from './FinalFields.jsx'
import { patchIntent, renameIntent, removeIntent } from '../../dialog/canvas/finalEdit.js'
import { asList } from '../../dialog/engine/dialogLines.js'

const rows = s => String(s ?? '').split('\n').map(x => x.trim()).filter(Boolean)
const FLAGS = [['target', 'Это целевая фраза'], ['transfer', 'Это перенос (рамка фразы с новым содержанием)'], ['retry', 'Возврат: Мия отвечает, но ход не двигается']]

// Боковой редактор ожидаемого ответа ученика (зелёная / золотая / фиолетовая / жёлтая нода): что принимаем, что Мия отвечает, куда сцена идёт дальше.
export default function FinalIntentForm({ dialog, visit, turn, intent, turns, onChange, onSelect }) {
  const set = patch => onChange(patchIntent(dialog, visit, turn.id, intent.id, patch))
  const goal = intent.target || intent.transfer
  return (
    <div className="fcForm">
      <h4>Ответ ученика в ходе «{turn.id}»</h4>
      <IdField label="Имя ответа (латиницей)" value={intent.id} onCommit={id => { const d = renameIntent(dialog, visit, turn.id, intent.id, id); onChange(d); if (d !== dialog) onSelect({ turnId: turn.id, intentId: id }) }} />
      <TextField area label="Что принимаем (шаблон на строку)" value={asList(intent.say).join('\n')} placeholder="(a)? pizza (please)?"
        onChange={v => set({ say: rows(v).length > 1 ? rows(v) : rows(v)[0] ?? '' })} />
      <p className="fcHint">Скобки с «?» — необязательные слова, «a|b» — любое из двух, «**» — слова из списка ниже.</p>
      <TextField label="Образцовый ответ (его подсказывает Пит)" value={intent.ideal} onChange={v => set({ ideal: v })} />
      {(intent.fillers || /\*\*/.test(asList(intent.say).join(' '))) && (
        <TextField label="Слова вместо «**» (через запятую)" value={(intent.fillers ?? []).join(', ')} onChange={v => set({ fillers: v.split(',').map(x => x.trim()).filter(Boolean) })} />
      )}
      {FLAGS.map(([k, t]) => (
        <label className="fcCheck" key={k}><input type="checkbox" checked={!!intent[k]} onChange={e => set({ [k]: e.target.checked })} /><span>{t}</span></label>
      ))}
      <LinesField label="Мия отвечает" lines={intent.react} onChange={v => set({ react: v })} />
      <LinesField label="Мия повторяет верно" hint="Ученик пропустил мелочь (артикль): Мия повторяет правильно, не поправляя" lines={intent.recast} onChange={v => set({ recast: v })} />
      {goal && <LinesField field="nearPrompt" label="Почти верно: переспрос" hint="Форма с ошибкой, 1-й раз. Целевую фразу здесь не называть" lines={intent.nearPrompt} onChange={v => set({ nearPrompt: v })} />}
      {goal && <LinesField field="nearRecast" label="Почти верно: верная форма" hint="Форма с ошибкой, 2-й раз: Мия произносит правильно" lines={intent.nearRecast} onChange={v => set({ nearRecast: v })} />}
      {!intent.retry && <NextField label="Куда дальше после этого ответа" value={intent.next} inherit={Array.isArray(turn.next) ? 'правило' : turn.next ?? ''} turns={turns.filter(t => t.id !== turn.id)} onChange={v => set({ next: v })} />}
      <div className="fcBtns">
        <button type="button" className="fcDanger" disabled={(turn.intents ?? []).length < 2} onClick={() => { onChange(removeIntent(dialog, visit, turn.id, intent.id)); onSelect({ turnId: turn.id }) }}>Удалить ответ</button>
      </div>
    </div>
  )
}
