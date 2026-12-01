import { memo, useEffect, useState } from 'react'
import PlayerTopBar from '../../player/PlayerTopBar.jsx'
import WaitingDots from '../../player/waiting/WaitingDots.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'
import { playSound } from '../../../shared/lib/sounds.js'

// Обычный чат с Питом вокруг сцены (до кафе и после) — КОПИЯ чата урока (владелец 2026-12-01): тот же корень `.lessonPlayer`, та же шапка (`PlayerTopBar`: назад, аватар, имя,
// «изучаем …», громкость, шестерёнка), та же лента `.playerFeed` (перевёрнутая прокруткой: новое сообщение внизу, история уходит вверх), те же ряды `.playerMsgRow` и пузыри
// `.playerMsgBubble--text`, индикатор «учитель печатает» (`WaitingDots`), звук «новое сообщение», въезд снизу. Ответы Пита выезжают по одному; кнопка действия лежит панелью
// у нижнего края (как панели ответа в уроке) и появляется, когда всё показано. messages — [{ id, text, tone? } | { id, kind: 'rules' }]; button — { label, onClick, disabled? };
// onClose — «назад» в шапке; quick — без пауз (тесты). title — что «изучаем» в шапке.
const typingMs = m => (m.kind === 'rules' ? 900 : Math.min(1400, 700 + String(m.text ?? '').length * 10))
const PANEL_H = 84 // место под нижнюю панель с кнопкой: лента держит его распоркой, как распорки панелей ответа в уроке

function DialogChat({ messages, button = null, onClose = null, quick = false, title = '', teacherName = 'Пит' }) {
  const [shown, setShown] = useState(quick ? messages.length : 0)
  useEffect(() => {
    if (quick || shown >= messages.length) return undefined
    const t = setTimeout(() => setShown(n => n + 1), typingMs(messages[shown]))
    return () => clearTimeout(t)
  }, [shown, messages, quick])
  useEffect(() => { if (shown > 0 && !quick) playSound('message-in', 'финал-диалог: чат') }, [shown, quick])
  const typing = shown < messages.length
  const ready = !typing && !!button
  return (
    <div className="lessonPlayer dlgChatRoot" data-testid="dialog-chat">
      <PlayerTopBar title={title} onClose={onClose ?? (() => {})} teacherName={teacherName} progress={0} />
      <div className="playerFeed">
        <div className="playerFeedInner">
          {messages.slice(0, shown).map(m => (
            <div key={m.id} className="playerMsgRow dlgRow">
              <div className={`playerMsgBubble playerMsgBubble--text${m.kind === 'rules' ? ' dlgBubbleRules' : ''}`}>
                {m.kind === 'rules' ? <DialogRulesCard /> : <p className={`playerText${m.tone ? ` dlgText--${m.tone}` : ''}`}>{m.text}</p>}
              </div>
            </div>
          ))}
          <div className="dlgChatSpacer" style={{ height: ready ? PANEL_H : 0 }} aria-hidden="true" />
        </div>
      </div>
      <WaitingDots visible={typing} />
      <div className={`dlgChatPanel${ready ? ' is-on' : ''}`}>
        {button && <button type="button" className="dlgChatBtn" disabled={!ready || button.disabled} onClick={button.onClick} data-testid="dialog-chat-btn">{button.label}</button>}
      </div>
    </div>
  )
}

export default memo(DialogChat)
