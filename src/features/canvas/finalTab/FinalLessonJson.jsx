import { useState } from 'react'
import { setLesson } from '../../dialog/canvas/finalMetaEdit.js'

// Репетиция перед сценой (dialog.lesson) в панели «Сцена» холста финала — пока JSON-ом: шаги (или урок целиком) правятся текстом, «Записать» прогоняет линтер репетиции
// (engine/dialogLintLesson.js) и пишет в диалог только то, что без ошибок; ошибки показаны списком по-русски. Формат шага — dialog/lesson/lessonScript.js. Пусто — репетиции нет.
export default function FinalLessonJson({ dialog, onChange }) {
  const steps = dialog.lesson && typeof dialog.lesson === 'object' ? dialog.lesson.steps : null
  const [draft, setDraft] = useState(null)
  const [res, setRes] = useState(null) // { error, problems } последней попытки записать
  const shown = draft ?? (dialog.lesson == null ? '' : JSON.stringify(Array.isArray(steps) ? steps : dialog.lesson, null, 2))
  const apply = () => {
    const r = setLesson(dialog, shown)
    setRes(r)
    if (r.dialog) { setDraft(null); onChange(r.dialog) }
  }
  return (
    <div className="fcLines" data-testid="final-lesson-json">
      <div className="fcLinesTop"><span>Репетиция перед сценой{Array.isArray(steps) ? ` · шагов ${steps.length}` : dialog.lesson == null ? ' · нет' : ''}</span></div>
      <p className="fcHint">Шаги репетиции списком JSON: {'[{ "id", "bridge": [слова Пита], "ask": { "text", "ru" }, "mean", "pills": [{ "en", "ru" }], "lead", "pick", "turn", "reply": { "text", "ru" } }]'}. Фраза ask — реплика Мии из сцены слово в слово. Можно вставить урок целиком ({'{ "key", "intro", "steps", "outro" }'}). Пусто — репетиции нет.</p>
      <label className="fcField">
        <textarea className="fcJson" rows={10} value={shown} spellCheck={false} onChange={e => { setDraft(e.target.value); setRes(null) }} aria-label="Шаги репетиции, JSON" />
      </label>
      <div className="fcRow">
        <button type="button" className="fcBarBtn" disabled={draft == null} onClick={apply} data-testid="final-lesson-apply">Проверить и записать</button>
        {draft != null && <button type="button" className="fcBarBtn" onClick={() => { setDraft(null); setRes(null) }}>Отменить правку</button>}
      </div>
      {res?.error && <p className="fcHint fcErr" role="alert">{res.error}</p>}
      {res && !res.error && <p className="fcHint fcOk" role="status">Записано в диалог{res.problems.length ? `, предупреждений: ${res.problems.length}` : ''}</p>}
      {res?.problems?.length > 0 && <ul className="fcHint fcProblems">{res.problems.map((p, i) => <li key={i} className={p.level === 'error' ? 'fcErr' : ''}>{p.path}: {p.text}</li>)}</ul>}
    </div>
  )
}
