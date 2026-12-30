import { useMemo, useState } from 'react'
import { LADDER_MAX, addRow, searchPool } from './ladderForm.js'

// Выбор слова в лесенку: поиск по слову, переводу и названию фразы; годные сверху. Негодное взять нельзя — рядом написано, чего не хватает.
const SHOWN = 40 // длинный список не рисуем целиком — сузь поиском

export default function LadderPicker({ pool, rows, edit, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const list = useMemo(() => searchPool(pool, q, rows), [pool, q, rows])
  const full = rows.length >= LADDER_MAX
  if (!open) return <button type="button" className="ldAdd" disabled={disabled || full} onClick={() => setOpen(true)} data-testid="ladder-add">{full ? `В лесенке уже ${LADDER_MAX} слов — больше нельзя` : '+ Добавить слово из фраз'}</button>
  return (
    <div className="ldPick" data-testid="ladder-picker">
      <div className="ldPickHead">
        <input className="ldSearch" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Найти слово, перевод или фразу" aria-label="Поиск слова" />
        <button type="button" className="ldBtn" onClick={() => { setOpen(false); setQ('') }}>Закрыть</button>
      </div>
      {full && <p className="ldWarn">В лесенке уже {LADDER_MAX} слов — убери одно, чтобы добавить другое.</p>}
      <div className="ldPickList">
        {list.slice(0, SHOWN).map(p => {
          const off = disabled || full || p.added || !!p.why
          return (
            <button key={p.word} type="button" className={p.why ? 'ldCand ldCandBad' : 'ldCand'} disabled={off} onClick={() => edit(r => addRow(r, p))} data-testid="ladder-cand" data-word={p.word}>
              <span className="ldCandTop"><span className="ldWord">{p.word}</span><span className="ldTr">{p.translation || '—'}</span><span className="ldLevel">{p.why ? 'нельзя' : p.added ? 'уже в лесенке' : p.level}</span></span>
              <span className="ldMod">{p.why ? p.why : `из фразы «${p.moduleTitle}»`}</span>
            </button>
          )
        })}
        {!list.length && <p className="aeHint">Ничего не найдено. В лесенку идут только слова опубликованных фраз.</p>}
        {list.length > SHOWN && <p className="aeHint">Показаны первые {SHOWN} из {list.length} — уточни поиск.</p>}
      </div>
    </div>
  )
}
