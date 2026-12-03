import { NO_AUTOCORRECT } from '../../../../shared/lib/noAutoCorrectProps.js'

// Поля редакторов нод сцены финала — на тех же классах, что поля нод урока (.nodeTextInput), чтобы ноды сцены выглядели и вели себя как остальные ноды холста.
export function Txt({ label, value, onChange, placeholder, area = false, rows = 2 }) {
  const Tag = area ? 'textarea' : 'input'
  return (
    <label className="dlgField">
      {label && <span className="dlgLbl">{label}</span>}
      <Tag className="nodeTextInput" value={value ?? ''} placeholder={placeholder} rows={area ? rows : undefined} {...NO_AUTOCORRECT} onClick={e => e.stopPropagation()} onChange={e => onChange(e.target.value)} />
    </label>
  )
}

/** Реплики «английский + перевод»: первая звучит, остальные — варианты по кругу */
export function Lines({ label, lines, onChange, hint }) {
  const list = lines ?? []
  const set = (i, patch) => onChange(list.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  return (
    <div className="dlgField">
      <div className="dlgLblRow"><span className="dlgLbl">{label}</span><button type="button" className="dlgMini" onClick={e => { e.stopPropagation(); onChange([...list, { text: '', ru: '' }]) }} aria-label={`Добавить вариант: ${label}`}>+</button></div>
      {hint && <p className="dlgHint">{hint}</p>}
      {list.map((l, i) => (
        <div className="dlgLine" key={i}>
          <textarea className="nodeTextInput" rows={2} value={l.text ?? ''} placeholder="English" {...NO_AUTOCORRECT} onClick={e => e.stopPropagation()} onChange={e => set(i, { text: e.target.value })} aria-label={`${label}, английский ${i + 1}`} />
          <textarea className="nodeTextInput dlgRu" rows={2} value={l.ru ?? ''} placeholder="Перевод" onClick={e => e.stopPropagation()} onChange={e => set(i, { ru: e.target.value })} aria-label={`${label}, перевод ${i + 1}`} />
          {list.length > 1 && <button type="button" className="dlgMini" onClick={e => { e.stopPropagation(); onChange(list.filter((_, k) => k !== i)) }} aria-label={`Убрать вариант ${i + 1}`}>×</button>}
        </div>
      ))}
    </div>
  )
}

export function Check({ label, checked, onChange }) {
  return <label className="dlgChk" onClick={e => e.stopPropagation()}><input type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} /><span>{label}</span></label>
}
