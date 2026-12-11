import { useState } from 'react'
import { createPortal } from 'react-dom'
import NoteDialog from '../review/NoteDialog.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { useDragWindow } from '../review/useDragWindow.js'
import { buildFinalNotes, notesComment } from '../../dialog/review/finalNotes.js'

// Окно «Замечания» финала — как окно замечаний «Разбора урока» (те же стили rvwNt*): список, удалить, общее замечание, отправка в GitHub (ветка logs) — дальше владелец пишет «читай лог».
// at — к чему сейчас пишется замечание (объект места или 'general'); список открыт, когда open.
export default function FinalNotes({ dialog, store, at, onAt, open, onOpen }) {
  const { notes, add, remove, clear } = store
  const [msg, setMsg] = useState('')
  const { boxRef, style, onHeadMouseDown, onBoxMouseDown, reset } = useDragWindow('pithy-final-win:notes')
  const send = (comment, opts) => sendLogs({ comment: notesComment(dialog, notes, comment), ...opts, journal: { name: `pithy-final-notes-${dialog?.id ?? 'empty'}.json`, text: JSON.stringify(buildFinalNotes({ dialog, notes }), null, 2) }, debugLines: [], last: null })
  return (
    <>
      {at && <NoteDialog title={at === 'general' ? 'Общее замечание к финалу' : `Замечание: ${at.who === 'you' ? 'ответ ученика' : 'Мия'} — «${at.quote}»`} onSave={(t, x) => { add(at === 'general' ? null : at, t, x); onAt(null) }} onClose={() => onAt(null)} />}
      {open && createPortal(
        <div className="rvwNtBack" onMouseDown={e => e.stopPropagation()}>
          <div ref={boxRef} style={style} className="rvwNtBox rvwNtWide" data-testid="final-notes" onMouseDown={e => { e.stopPropagation(); onBoxMouseDown(e) }}>
            <div className="rvwNtHead" title="Тащи за шапку; двойной клик — в центр" onMouseDown={onHeadMouseDown} onDoubleClick={reset}><b>Замечания ({notes.length})</b><button type="button" className="rvwBtn" onClick={() => onOpen(false)}>Закрыть</button></div>
            <div className="rvwNtList rvwNtScroll">
              {!notes.length && <div className="rvwEmpty">Пока пусто. Нажми 💬 у реплики Мии или у выбранного ответа в ленте</div>}
              {notes.map(n => (
                <div key={n.id} className="rvwNtItem">
                  <div className="rvwNtLink">{n.ref ? `${n.visit === 2 ? 'Визит 2 · ' : ''}ход «${n.turn}» · ${n.who === 'you' ? 'ответ ученика' : 'Мия'}` : 'Общее замечание'}</div>
                  {n.quote && <div className="rvwNtQuote">{n.quote}</div>}
                  <div className="rvwNtRow"><span>{n.template && <i>{n.template}{n.text ? ': ' : ''}</i>}{n.text}</span><button type="button" className="rvwBtn" onClick={() => remove(n.id)}>Удалить</button></div>
                </div>
              ))}
            </div>
            <div className="rvwNtBtns">
              <button type="button" className="rvwBtn" onClick={() => onAt('general')}>+ Общее замечание</button>
              <button type="button" className="rvwBtn" disabled={!notes.length} onClick={() => { if (window.confirm('Удалить все замечания?')) clear() }}>Очистить все</button>
              <span className="rvwSpacer" />
              {msg && <span className="rvwInfo rvwInfoOk">{msg}</span>}
              {notes.length > 0 && <SendLogButton className="rvwBtn rvwBtnPrimary" label="📤 Отправить в GitHub" send={send} onResult={setMsg} data-testid="final-notes-send" />}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
