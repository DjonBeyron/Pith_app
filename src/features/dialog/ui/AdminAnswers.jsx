import { memo, useMemo, useState } from 'react'
import { answersOf } from '../review/reviewModel.js'

// Подсказка АДМИНУ (владелец 2026-12-01): мини-кнопка «✓» — поверх интерфейса показывает, что надо сказать в этом ходу (ответы всех интентов: цель/перенос помечены, первые варианты шаблона).
// Нужна, чтобы быстро пройти сценарий при проверке. Ученик её не видит (экран показывает кнопку только админу). Тап по кнопке или по карточке — скрыть; появляется «пружинкой» (popSpringIn).
function AdminAnswers({ turn }) {
  const [open, setOpen] = useState(false)
  const rows = useMemo(() => (turn?.intents ?? []).map(it => ({ id: it.id, flag: it.target ? 'цель' : it.transfer ? 'перенос' : it.retry ? 'возврат' : '', say: answersOf(it).shown.slice(0, 3) })), [turn])
  return (
    <>
      <button type="button" className="dlgAdminBtn" onClick={() => setOpen(o => !o)} aria-label="Что сказать (админ)" aria-expanded={open} title="Что сказать в этом ходу">✓</button>
      {open && (
        <div className="dlgAdminCard" role="dialog" aria-label="Что сказать" onClick={() => setOpen(false)} data-testid="dialog-admin-answers">
          <b>Ход «{turn?.id}» — скажи:</b>
          {rows.map(r => (
            <p key={r.id}><i>{r.id}{r.flag ? ` · ${r.flag}` : ''}</i>{r.say.map(a => <code key={a}>{a}</code>)}</p>
          ))}
        </div>
      )}
    </>
  )
}

export default memo(AdminAnswers)
