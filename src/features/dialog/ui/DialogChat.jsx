import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { DoorOpen, Lock, Mic } from 'lucide-react'
import PlayerTopBar from '../../player/PlayerTopBar.jsx'
import WaitingDots from '../../player/waiting/WaitingDots.jsx'
import SceneModule from '../../player/modules/scene/SceneModule.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'
import DialogChatVoice from './DialogChatVoice.jsx'
import DialogReportCard from './DialogReportCard.jsx'
import { pitCircleData } from './pitScene.js'
import { withVoice } from '../dialogVoice.js'
import { REST_MS, typingMs } from './dialogChatPace.js'
import { playSound } from '../../../shared/lib/sounds.js'

// Обычный чат с Питом вокруг сцены (до кафе и после) — КОПИЯ чата урока (владелец 2026-12-01): корень `.lessonPlayer`, шапка `PlayerTopBar`, лента `.playerFeed` (новое сообщение внизу), ряды `.playerMsgRow`,
// пузыри `.playerMsgBubble--text`, «печатает» (`WaitingDots`), звук нового сообщения, въезд снизу. Сообщения идут ПО ОЧЕРЕДИ, не шквалом: видео-кружок Пита и голосовые «держат» очередь, пока играют
// (следующее появляется после них); обычный текст — после паузы «печатает». Виды: text { text, tone? } | voice { text } (настоящее голосовое урока — AudioModule, DialogChatVoice) | circle { lines }
// (настоящий кружок урока — нода `scene` в режиме circle) | rules (схема) | report { data } («картинка»-итог после кафе, DialogReportCard).
// me { text } — ответ ученика пузырём справа. choice — { options: [{ id, text }], onPick(id) }: панель «выбери слово» у нижнего края, когда всё показано (вид панели урока, choose-word.css).
// waiting — Пит «печатает», хотя новых сообщений пока нет (после кафе, пока считается итог). Чат один на весь финал: после кафе в него дописываются сообщения разбора.
// go { title, text } — карточка перехода в сцену прямо в чате (вид ссылки на урок, свой цвет): onGo — тап по ней, goReady — озвучка загружена.
// voice — карта озвучки (dialog.voice, по тексту), srcOf — прогретые файлы; button — { label, onClick, disabled? } панелью у нижнего края, когда всё показано; quick — без пауз (тесты).
const CHOICE_ROW_H = 47, CHOICE_PAD = 30 // панель выбора: строка варианта (с зазором) и поля
const PANEL_H = 84 // место под нижнюю панель с кнопкой: лента держит его распоркой, как распорки панелей ответа в уроке
const BLOCKING = new Set(['circle', 'voice'])

function CircleMsg({ msg, voice, onDone }) {
  const node = useMemo(() => ({ id: `dlg-${msg.id}`, type: 'scene', typeData: { scene: pitCircleData(msg.lines.map(text => withVoice({ text }, voice))) } }), [msg, voice])
  useEffect(() => { const t = setTimeout(onDone, 30000); return () => clearTimeout(t) }, [onDone]) // запасной выход: кружок не доиграл — очередь не встаёт
  return <div className="dlgRow"><SceneModule node={node} onDone={onDone} /></div> // кружок въезжает снизу, как любое сообщение чата (владелец 2026-12-10)
}

// Карточка в чате в виде ссылки на урок (классы lesson-ref.css), в своём, золотом цвете (.dlgGo): переход в сцену («Отправиться в Микафе», подпись — задание) и «Урок с Питом» (lesson).
// card — живое состояние карточки от экрана: { ready, locked, caption }; закрытая (locked) — с замком и не нажимается (кафе до урока).
function GoMsg({ msg, onGo, card = null }) {
  const lesson = msg.kind === 'lesson', locked = !!card?.locked
  const Icon = locked ? Lock : lesson ? Mic : DoorOpen
  return (
    <div className="playerMsgRow dlgRow">
      <div className={`playerMsgBubble playerMsgBubble--text playerMsgBubble--lessonRef dlgGo${lesson ? ' dlgGo--lesson' : ''}${locked ? ' is-locked' : ''}`}>
        <button type="button" className="playerLessonRefPreview playerLessonRefPreview--last" onClick={onGo} disabled={locked || card?.ready === false} data-testid={lesson ? 'dialog-lesson-btn' : 'dialog-chat-btn'}>
          <span className="playerLessonRefBar" />
          <span className="playerLessonRefIconWrap"><Icon size={16} /></span>
          <span className="playerLessonRefBody"><span className="playerLessonRefTitle">{msg.title}</span>{(card?.caption || msg.text) && <span className="playerLessonRefCaption">{card?.caption || msg.text}</span>}</span>
        </button>
      </div>
    </div>
  )
}

function DialogChat({ messages, voice = null, srcOf = null, button = null, onGo = null, goReady = true, onLesson = null, cards = null, choice = null, waiting = false, onClose = null, quick = false, title = '', teacherName = 'Пит' }) {
  const [shown, setShown] = useState(quick ? messages.length : 0)
  const [busy, setBusy] = useState(false)
  const [dotsFor, setDotsFor] = useState(-1) // для какого по счёту сообщения уже идут точки «печатает» — после короткой тишины, не сразу за прошлым сообщением
  useEffect(() => {
    if (quick || busy || shown >= messages.length) return undefined
    const m = messages[shown]
    const rest = shown === 0 || m.kind === 'me' ? 0 : REST_MS
    const d = setTimeout(() => setDotsFor(shown), rest)
    const t = setTimeout(() => { setShown(n => n + 1); if (BLOCKING.has(m.kind)) setBusy(true) }, rest + typingMs(m))
    return () => { clearTimeout(d); clearTimeout(t) }
  }, [shown, busy, messages, quick])
  useEffect(() => { if (shown > 0 && !quick && !BLOCKING.has(messages[shown - 1]?.kind) && messages[shown - 1]?.kind !== 'me') playSound('message-in', 'финал-диалог: чат') }, [shown, quick]) // eslint-disable-line react-hooks/exhaustive-deps -- звук на новое сообщение, а не на смену списка
  const release = useCallback(() => setBusy(false), [])
  const typing = !busy && shown < messages.length
  const idle = !typing && !busy && shown >= messages.length
  const ready = idle && !!button, pick = idle && !!choice
  return (
    <div className="lessonPlayer dlgChatRoot" data-testid="dialog-chat">
      <PlayerTopBar title={title} onClose={onClose ?? (() => {})} teacherName={teacherName} progress={0} />
      <div className="playerFeed">
        <div className="playerFeedInner">
          {messages.slice(0, shown).map(m => (
            m.kind === 'go' ? <GoMsg key={m.id} msg={m} onGo={onGo} card={{ ready: goReady, ...cards?.go }} />
              : m.kind === 'lesson' ? <GoMsg key={m.id} msg={m} onGo={onLesson} card={cards?.lesson} />
              : m.kind === 'circle' ? <CircleMsg key={m.id} msg={m} voice={voice} onDone={release} />
              : m.kind === 'report' ? <DialogReportCard key={m.id} data={m.data} />
              : m.kind === 'voice' ? <DialogChatVoice key={m.id} id={m.id} text={m.text} voiceLine={withVoice({ text: m.text }, voice)} srcOf={srcOf} onDone={release} />
              : m.kind === 'me' ? <div key={m.id} className="playerMsgRow playerMsgRowRight dlgRow"><div className="playerMsgBubble playerMsgBubble--response">{m.text}</div></div>
                : (
                  <div key={m.id} className="playerMsgRow dlgRow">
                    <div className={`playerMsgBubble playerMsgBubble--text${m.kind === 'rules' ? ' dlgBubbleRules' : ''}`}>
                      {m.kind === 'rules' ? <DialogRulesCard />
                        : <p className={`playerText${m.tone ? ` dlgText--${m.tone}` : ''}`}>{m.text}</p>}
                    </div>
                  </div>
                )
          ))}
          <div className="dlgChatSpacer" style={{ height: ready ? PANEL_H : pick ? CHOICE_PAD + CHOICE_ROW_H * choice.options.length : 0 }} aria-hidden="true" />
        </div>
      </div>
      <WaitingDots visible={(typing && dotsFor === shown) || (waiting && idle)} />
      {choice && (
        <div className={`chooseWordPanel dlgChoice${pick ? ' chooseWordPanelVisible' : ''}`} data-testid="dialog-choice">
          <div className="chooseWordInner">{choice.options.map(o => <button type="button" key={o.id} className="chooseWordBtn" disabled={!pick} onClick={() => choice.onPick(o.id)} data-testid={`dialog-choice-${o.id}`}>{o.text}</button>)}</div>
        </div>
      )}
      <div className={`dlgChatPanel${ready ? ' is-on' : ''}`}>
        {button && <button type="button" className="dlgChatBtn" disabled={!ready || button.disabled} onClick={button.onClick} data-testid="dialog-chat-btn">{button.label}</button>}
      </div>
    </div>
  )
}

export default memo(DialogChat)
