import { useState } from 'react'
import HelpButton from './help/HelpButton.jsx'
import { rowShort } from './launchRowText.js'

// Одно условие наполнения — одной строкой: значок, название, «есть X из Y», «?» (зачем это нужно — текст why из
// launchThresholds.js). Нажатие на строку раскрывает, что сделать, и список конкретных фраз/слов.
const MARK = { ok: '✓', fail: '!', nodata: '…', info: 'i' }

export default function LaunchRow({ row: r }) {
  const [open, setOpen] = useState(false)
  const more = r.items.length > 0 || !!r.note || (r.status === 'fail' && (!!r.hint || r.kind === 'percent'))
  return (
    <section className={`lnRow lnRow_${r.soft ? 'soft' : r.status}`} data-testid="launch-row" data-id={r.id} data-status={r.status} data-soft={r.soft ? '1' : undefined}>
      <div className="lnTop">
        <button type="button" className="lnMain" onClick={() => setOpen(o => !o)} disabled={!more} aria-expanded={more ? open : undefined}>
          <span className="lnMark" aria-hidden="true">{r.soft ? '!' : MARK[r.status]}</span>
          <span className="lnTitle">{r.title}</span>
          <span className="lnShort">{rowShort(r)}{more ? (open ? ' ▴' : ' ▾') : ''}</span>
        </button>
        <HelpButton id={`row-${r.id}`} title={r.title} text={r.why} />
      </div>
      {open && (
        <div className="lnMore" data-testid="launch-row-more">
          {r.status === 'fail' && r.kind === 'percent' && <p className="lnHint">Не хватает ещё {r.missing} шт. ({r.count} из {r.total}).</p>}
          {r.status === 'fail' && r.hint && <p className="lnHint">{r.hint}</p>}
          {r.note && <p className="lnNote">{r.note}</p>}
          {r.items.length > 0 && (
            <>
              <p className="lnItemsLabel">{r.itemsLabel} ({r.items.length})</p>
              <ul className="lnItems">
                {r.items.map(i => (
                  <li key={i.id}>
                    <span className="lnItemTitle">{i.title}</span>
                    {i.id !== i.title && <code className="lnItemId">{i.id}</code>}
                    {i.note && <em className="lnItemNote">{i.note}</em>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  )
}
