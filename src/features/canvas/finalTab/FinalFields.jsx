import { useState } from 'react'
import { lineOf, asList } from '../../dialog/engine/dialogLines.js'

// Поля бокового редактора холста финала: строка текста, имя (id) с записью по уходу из поля, список реплик «английский + перевод», выбор «куда дальше».
// field — имя поля диалога: по нему правка прокручивается к нужному месту, когда на холсте нажали ноду события (FinalCanvas.jsx).
export function TextField({ label, value, onChange, placeholder, area }) {
  const Tag = area ? 'textarea' : 'input'
  return (
    <label className="fcField">
      <span>{label}</span>
      <Tag value={value ?? ''} placeholder={placeholder} rows={area ? 3 : undefined} spellCheck={false} onChange={e => onChange(e.target.value)} />
    </label>
  )
}

/** Имя хода / ответа: пишется в диалог, когда поле теряет фокус или по Enter (иначе каждая буква переименовывала бы ноду и стрелки) */
export function IdField({ label, value, onCommit }) {
  const [draft, setDraft] = useState(null)
  const commit = () => { if (draft != null && draft.trim() && draft.trim() !== value) onCommit(draft.trim()); setDraft(null) }
  return (
    <label className="fcField">
      <span>{label}</span>
      <input value={draft ?? value} spellCheck={false} onChange={e => setDraft(e.target.value.replace(/[^a-z0-9_-]/gi, ''))} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    </label>
  )
}

/** Список реплик Мии: английский текст и русский перевод; пустой список убирает поле из диалога */
export function LinesField({ label, hint, lines, onChange, field }) {
  const list = asList(lines).map(lineOf).map(l => ({ text: l.text ?? '', ru: l.ru ?? '' }))
  const set = (i, patch) => onChange(list.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  return (
    <div className="fcLines" data-field={field}>
      <div className="fcLinesTop"><span>{label}</span><button type="button" onClick={() => onChange([...list, { text: '', ru: '' }])} aria-label={`Добавить реплику: ${label}`}>+</button></div>
      {hint && <p className="fcHint">{hint}</p>}
      {list.map((l, i) => (
        <div className="fcLine" key={i}>
          <input value={l.text} placeholder="English" spellCheck={false} onChange={e => set(i, { text: e.target.value })} aria-label={`${label}, английский ${i + 1}`} />
          <input value={l.ru} placeholder="Перевод" onChange={e => set(i, { ru: e.target.value })} aria-label={`${label}, перевод ${i + 1}`} />
          <button type="button" onClick={() => onChange(list.filter((_, k) => k !== i))} aria-label={`Убрать реплику ${i + 1}`}>×</button>
        </div>
      ))}
    </div>
  )
}

/** Куда ведёт ход или ответ. Правило со счётчиком (список) с холста не правится — только в JSON */
export function NextField({ label, value, turns, inherit, onChange }) {
  if (Array.isArray(value)) return <p className="fcHint">{label}: правило со счётчиком, правится во вкладке JSON</p>
  return (
    <label className="fcField">
      <span>{label}</span>
      <select value={value ?? ''} onChange={e => onChange(e.target.value)}>
        {inherit != null && <option value="">как у хода ({inherit || 'конец'})</option>}
        {turns.map(t => <option key={t.id} value={t.id}>{t.id}{t.label ? ` — ${t.label}` : ''}</option>)}
        <option value="end">конец сцены</option>
      </select>
    </label>
  )
}
