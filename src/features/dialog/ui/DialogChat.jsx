import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import PlayerTopBar from '../../player/PlayerTopBar.jsx'
import WaitingDots from '../../player/waiting/WaitingDots.jsx'
import SceneModule from '../../player/modules/scene/SceneModule.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'
import DialogVoiceMsg from './DialogVoiceMsg.jsx'
import { pitCircleData } from './pitScene.js'
import { withVoice } from '../dialogVoice.js'
import { playSound } from '../../../shared/lib/sounds.js'

// Обычный чат с Питом вокруг сцены (до кафе и после) — КОПИЯ чата урока (владелец 2026-12-01): корень `.lessonPlayer`, шапка `PlayerTopBar`, лента `.playerFeed` (новое сообщение внизу), ряды `.playerMsgRow`,
// пузыри `.playerMsgBubble--text`, «печатает» (`WaitingDots`), звук нового сообщения, въезд снизу. Сообщения идут ПО ОЧЕРЕДИ, не шквалом: видео-кружок Пита и голосовые «держат» очередь, пока играют
// (следующее появляется после них); обычный текст — после паузы «печатает». Виды: text { text, tone? } | voice { text } | circle { lines } (настоящий кружок урока — нода `scene` в режиме circle) | rules (схема).
// voice — карта озвучки (dialog.voice, по тексту), srcOf — прогретые файлы; button — { label, onClick, disabled? } панелью у нижнего края, когда всё показано; quick — без пауз (тесты).
const typingMs = m => (m.kind === 'rules' ? 900 : m.kind === 'circle' ? 700 : m.kind === 'voice' ? 1100 : Math.min(1400, 700 + String(m.text ?? '').length * 10))
const PANEL_H = 84 // место под нижнюю панель с кнопкой: лента держит его распоркой, как распорки панелей ответа в уроке
const BLOCKING = new Set(['circle', 'voice'])

function CircleMsg({ msg, voice, onDone }) {
  const node = useMemo(() => ({ id: `dlg-${msg.id}`, type: 'scene', typeData: { scene: pitCircleData(msg.lines.map(text => withVoice({ text }, voice))) } }), [msg, voice])
  useEffect(() => { const t = setTimeout(onDone, 30000); return () => clearTimeout(t) }, [onDone]) // запасной выход: кружок не доиграл — очередь не встаёт
  return <SceneModule node={node} onDone={onDone} />
}

function DialogChat({ messages, voice = null, srcOf = null, button = null, onClose = null, quick = false, title = '', teacherName = 'Пит' }) {
  const [shown, setShown] = useState(quick ? messages.length : 0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (quick || busy || shown >= messages.length) return undefined
    const m = messages[shown]
    const t = setTimeout(() => { setShown(n => n + 1); if (BLOCKING.has(m.kind)) setBusy(true) }, typingMs(m))
    return () => clearTimeout(t)
  }, [shown, busy, messages, quick])
  useEffect(() => { if (shown > 0 && !quick && !BLOCKING.has(messages[shown - 1]?.kind)) playSound('message-in', 'финал-диалог: чат') }, [shown, quick, messages])
  const release = useCallback(() => setBusy(false), [])
  const typing = !busy && shown < messages.length
  const ready = !typing && !busy && shown >= messages.length && !!button
  return (
    <div className="lessonPlayer dlgChatRoot" data-testid="dialog-chat">
      <PlayerTopBar title={title} onClose={onClose ?? (() => {})} teacherName={teacherName} progress={0} />
      <div className="playerFeed">
        <div className="playerFeedInner">
          {messages.slice(0, shown).map(m => (
            m.kind === 'circle'
              ? <CircleMsg key={m.id} msg={m} voice={voice} onDone={release} />
              : (
                <div key={m.id} className="playerMsgRow dlgRow">
                  <div className={`playerMsgBubble playerMsgBubble--text${m.kind === 'rules' ? ' dlgBubbleRules' : ''}`}>
                    {m.kind === 'rules' ? <DialogRulesCard />
                      : m.kind === 'voice' ? <DialogVoiceMsg text={m.text} audio={withVoice({ text: m.text }, voice)?.audio ?? null} duration={withVoice({ text: m.text }, voice)?.duration ?? null} srcOf={srcOf} onDone={release} />
                        : <p className={`playerText${m.tone ? ` dlgText--${m.tone}` : ''}`}>{m.text}</p>}
                  </div>
                </div>
              )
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
