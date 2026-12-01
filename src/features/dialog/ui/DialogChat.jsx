import { memo, useEffect, useRef, useState } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'

// Обычный чат с Питом вокруг сцены (до кафе и после): сообщения Пита выезжают по одному с «печатает…», потом появляется кнопка (button = { label, onClick }).
// Стиль — чат приложения (тёмный пузырь учителя, Montserrat). messages — [{ id, text } | { id, kind: 'rules' }], tone 'xp' | 'ok' | 'muted' красит строку.
// quick — без пауз (тесты / повторный показ). onClose — крестик «выйти» (в итоге его нет: выход — кнопка).
const typingMs = m => (m.kind === 'rules' ? 700 : Math.min(1300, 500 + String(m.text ?? '').length * 14))

function DialogChat({ messages, button = null, onClose = null, quick = false, title = 'Пит' }) {
  const [shown, setShown] = useState(quick ? messages.length : 0)
  const bodyRef = useRef(null)
  useEffect(() => {
    if (quick || shown >= messages.length) return undefined
    const t = setTimeout(() => setShown(n => n + 1), typingMs(messages[shown]))
    return () => clearTimeout(t)
  }, [shown, messages, quick])
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [shown])
  const typing = shown < messages.length
  const done = !typing
  return (
    <div className="dlgChat" data-testid="dialog-chat">
      <div className="dlgChatHead">
        <span className="dlgChatAva"><PitAvatar size={38} /></span>
        <span className="dlgSheetName">{title}<small>на связи</small></span>
        {onClose && <button type="button" className="dlgChatX" onClick={onClose} aria-label="Закрыть">✕</button>}
      </div>
      <div className="dlgChatBody" ref={bodyRef} role="log" aria-live="polite">
        {messages.slice(0, shown).map(m => (
          m.kind === 'rules'
            ? <div key={m.id} className="dlgChatRow"><DialogRulesCard /></div>
            : <p key={m.id} className={`dlgMsg dlgMsg--pit${m.tone ? ` dlgMsg--${m.tone}` : ''}`}>{m.text}</p>
        ))}
        {typing && <p className="dlgMsg dlgMsg--pit dlgTyping" aria-label="Пит печатает"><i /><i /><i /></p>}
      </div>
      <div className="dlgChatFoot">
        {button && <button type="button" className={`dlgChatBtn${done ? ' is-on' : ''}`} disabled={!done} onClick={button.onClick} data-testid="dialog-chat-btn">{button.label}</button>}
      </div>
    </div>
  )
}

export default memo(DialogChat)
