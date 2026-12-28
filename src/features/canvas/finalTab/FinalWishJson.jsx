import { useState } from 'react'
import { setWishOrder, wishOrder } from '../../dialog/canvas/finalMetaEdit.js'

// Подробный разбор того, что ученик принёс (dialog.wish.misses / item / doneExtra), в панели «Сцена» холста финала — JSON-ом с проверкой: «Проверить и записать» прогоняет линтер
// (engine/dialogLintOwn.js: ответы из got / unless есть в сцене, у случаев есть текст) и пишет в диалог только то, что без ошибок. По нему Пит после сцены говорит, что не так
// («чай с сахаром, а я просил без») и как назвать принесённое ({заказ} в outro.wishDone / wishMissed). Пусто — Пит судит только по списку ответов (wish.intents).
export default function FinalWishJson({ dialog, onChange }) {
  const [draft, setDraft] = useState(null)
  const [res, setRes] = useState(null) // { error, problems } последней попытки записать
  const cur = wishOrder(dialog)
  const shown = draft ?? (Object.keys(cur).length ? JSON.stringify(cur, null, 2) : '')
  const apply = () => {
    const r = setWishOrder(dialog, shown)
    setRes(r)
    if (r.dialog) { setDraft(null); onChange(r.dialog) }
  }
  return (
    <div className="fcLines" data-testid="final-wish-json">
      <div className="fcLinesTop"><span>Разбор принесённого{Object.keys(cur).length ? '' : ' · нет'}</span></div>
      <p className="fcHint">Что Пит скажет, если принесли не то: {'{ "misses": [{ "unless": [id ответов, при которых всё хорошо], "cases": [{ "got": "id ответа", "text": "что не так" }] }], "item": { "name": "чай", "before": [{ "got": ["large"], "text": "большой " }], "after": [{ "got": ["nosugar"], "text": " без сахара" }] }, "doneExtra": "текст, если всё так, но куплено лишнее" }'}. Тексты из cases встают в {'{что}'}, название — в {'{заказ}'} (заготовки wishDone / wishMissed в «Чате после»). Пусто — только список ответов выше.</p>
      <label className="fcField">
        <textarea className="fcJson" rows={8} value={shown} spellCheck={false} onChange={e => { setDraft(e.target.value); setRes(null) }} aria-label="Разбор принесённого, JSON" />
      </label>
      <div className="fcRow">
        <button type="button" className="fcBarBtn" disabled={draft == null} onClick={apply} data-testid="final-wish-apply">Проверить и записать</button>
        {draft != null && <button type="button" className="fcBarBtn" onClick={() => { setDraft(null); setRes(null) }}>Отменить правку</button>}
      </div>
      {res?.error && <p className="fcHint fcErr" role="alert">{res.error}</p>}
      {res && !res.error && <p className="fcHint fcOk" role="status">Записано в диалог{res.problems.length ? `, предупреждений: ${res.problems.length}` : ''}</p>}
      {res?.problems?.length > 0 && <ul className="fcHint fcProblems">{res.problems.map((p, i) => <li key={i} className={p.level === 'error' ? 'fcErr' : ''}>{p.path}: {p.text}</li>)}</ul>}
    </div>
  )
}
