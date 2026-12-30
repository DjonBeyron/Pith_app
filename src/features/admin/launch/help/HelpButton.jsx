import { createPortal } from 'react-dom'
import { useHudPopupExit } from '../../../../app/hudPopupState.js'
import { openHelp, closeHelp, useHelpOpen } from './helpStore.js'
import { HELP } from './helpTexts.js'
import '../../../../styles/admin-help.css'

// Кнопка «?» и её окно-пояснение (вкладка «Запуск»). id — ключ из helpTexts.js; либо свой заголовок и текст (title, text).
// caption — подпись перед знаком (кнопка-ссылка «Что значат цвета ?»).
// Окно одно на вкладку (helpStore.js), закрывается крестиком и тапом мимо. Появление и скрытие — стандарт приложения
// (popSpringIn / hudPopOut + useHudPopupExit).
export default function HelpButton({ id, title, text, label, caption }) {
  const open = useHelpOpen(id)
  const { shown, closing } = useHudPopupExit(open)
  const h = HELP[id] ?? { title, text: [].concat(text ?? []) }
  return (
    <>
      <button type="button" className={caption ? 'hpBtn hpBtnWide' : 'hpBtn'} aria-label={`Пояснение: ${label ?? h.title}`} aria-expanded={open} onClick={e => { e.stopPropagation(); openHelp(id) }} data-testid="help-btn" data-help={id}>{caption && <span className="hpCaption">{caption}</span>}<span className="hpMark">?</span></button>
      {shown && createPortal(
        <div className={closing ? 'hpBack hpBack--out' : 'hpBack'} onClick={closeHelp} data-testid="help-back">
          <div className={closing ? 'hpPop hpPop--out' : 'hpPop'} role="dialog" aria-label={h.title} onClick={e => e.stopPropagation()} data-testid="help-pop">
            <div className="hpHead">
              <span className="hpTitle">{h.title}</span>
              <button type="button" className="hpClose" aria-label="Закрыть пояснение" onClick={closeHelp}>✕</button>
            </div>
            {h.text.map(p => <p key={p} className="hpText">{p}</p>)}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
