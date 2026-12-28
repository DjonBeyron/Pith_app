import { useState } from 'react'
import { Check } from 'lucide-react'
import { phrasesLabel } from './phrasesLabel.js'

// «Сказано в кафе» (место — из данных финала) в карточке-итоге (владелец 2026-12-23): список свёрнут под треугольником, тап по заголовку разворачивает. Подпись «N фраз · показать» видна до первого раскрытия,
// треугольник до него же два раза мягко качается (dialog-report.css; не на слабом устройстве и не при reduced-motion). Заголовок — button: тап по нему не открывает итог урока (DialogChat tapEnd).
export default function DialogReportSaid({ said, ru = null, at = null }) {
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(false)
  return (
    <section className={`dlgRepBlock dlgRepFold${open ? ' is-open' : ''}${seen ? ' is-seen' : ''}`}>
      <h5>
        <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); setSeen(true) }} data-testid="dialog-report-said">
          <i className="dlgRepTri" aria-hidden="true" />Сказано {at || 'в сценке'}{!seen && <span className="dlgRepFoldHint">{phrasesLabel(said.length)} · показать</span>}
        </button>
      </h5>
      <div className="dlgRepFoldBody" aria-hidden={!open}>
        <div><ul className="dlgRepSaid">{said.map(t => <li key={t}><Check size={13} /><span>{t}{ru?.[t] && <i>{ru[t]}</i>}</span></li>)}</ul></div>
      </div>
    </section>
  )
}
