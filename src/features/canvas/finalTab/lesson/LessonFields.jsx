import { useState } from 'react'
import { toLines, fromLines } from '../../../dialog/canvas/finalLessonEdit.js'

// Поля мини-редактора репетиции (FinalLessonEditor.jsx): строка, список «по реплике на строку», галочка с пояснением и замечания линтера у карточки.
export function Line({ label, value, onChange, placeholder, list, en = false, small = false }) {
  return (
    <label className={`fleField${small ? ' fleField--small' : ''}`}>
      {label && <span>{label}</span>}
      <input value={value ?? ''} placeholder={placeholder} list={list} lang={en ? 'en' : undefined} spellCheck={false} onChange={e => onChange(e.target.value)} />
    </label>
  )
}

/** Несколько реплик, по одной на строку. Пишется сразу (проверка идёт на лету), а набранный текст с пустыми строками живёт до ухода из поля. one — одна строка пишется строкой, а не списком (поле turn) */
export function Lines({ label, value, onChange, placeholder, rows = 2, one = false }) {
  const [draft, setDraft] = useState(null)
  const type = text => { setDraft(text); const l = toLines(text); onChange(one && l.length === 1 ? l[0] : l) }
  return (
    <label className="fleField">
      {label && <span>{label}</span>}
      <textarea rows={Math.max(rows, (draft ?? fromLines(value)).split('\n').length)} value={draft ?? fromLines(value)} placeholder={placeholder} spellCheck={false} onChange={e => type(e.target.value)} onBlur={() => setDraft(null)} />
    </label>
  )
}

export function Flag({ label, hint, checked, onChange }) {
  return <label className="fleFlag"><input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} /><span><b>{label}</b>{hint && <small> — {hint}</small>}</span></label>
}

/** Скорость голоса реплики: 1 — обычная (в JSON не пишется) */
export function Rate({ value, onChange }) {
  return <label className="fleField fleField--rate"><span>Скорость голоса</span><input type="number" min="0.5" max="2" step="0.05" value={value ?? 1} onChange={e => { const v = Number(e.target.value); onChange(v > 0 && v !== 1 ? v : null) }} /></label>
}

export function Problems({ list }) {
  if (!list?.length) return null
  return <ul className="fleProblems" role="alert">{list.map((p, i) => <li key={i} className={p.level === 'error' ? 'drvBad' : 'drvWarn'}>{p.level === 'error' ? 'Ошибка' : 'Замечание'}: {p.text}</li>)}</ul>
}
