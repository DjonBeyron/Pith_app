import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DoorOpen, Lock } from 'lucide-react'
import PlayerTopBar from '../../player/PlayerTopBar.jsx'
import PlayerFeed, { MSG_SLIDE_MS, MSG_SOUND_AT } from '../../player/PlayerFeed.jsx'
import WaitingDots from '../../player/waiting/WaitingDots.jsx'
import SceneModule from '../../player/modules/scene/SceneModule.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'
import DialogChatVoice from './DialogChatVoice.jsx'
import DialogReportCard from './DialogReportCard.jsx'
import { pitCircleData } from './pitScene.js'
import { withVoice } from '../dialogVoice.js'
import { REST_MS, typingMs } from './dialogChatPace.js'
import { playSound, preloadSounds, unlockAudio } from '../../../shared/lib/sounds.js'
import { isMicBusy } from '../../../shared/lib/soundQuiet.js'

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
// Механика ленты — САМА лента урока (PlayerFeed.jsx), а не её подобие (жалоба владельца 2026-12-19: «в чате лаги, в чате урока их нет»): новая строка летит снизу, история едет одним слоем (FLIP на трансформе,
// раньше она прыгала на высоту сообщения одним кадром), звук «новое сообщение» — её же таймером к моменту посадки пузыря (раньше — в кадре вставки, вместе с монтированием), далёкие строки заморожены.
// Ей нужно то же устройство ленты, что в уроке: каждая строка `.playerMsgRow` — в своей обёртке, соседи обёрток — прошлые сообщения (по ним она меряет толчок истории).
// Распорка под нижнюю панель меняет высоту РАЗОМ, как распорки панелей урока; движение истории играет трансформ обёртки строк (.dlgFeedShift) — анимации высоты (раскладка всей ленты каждый кадр) нет.
const SHIFT_MS = 280, SHIFT_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const calm = () => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false } }

function CircleMsg({ msg, voice, onDone }) {
  const node = useMemo(() => ({ id: `dlg-${msg.id}`, type: 'scene', typeData: { scene: pitCircleData(msg.lines.map(text => withVoice({ text }, voice))) } }), [msg, voice])
  useEffect(() => { const t = setTimeout(onDone, 30000); return () => clearTimeout(t) }, [onDone]) // запасной выход: кружок не доиграл — очередь не встаёт
  return <div className="dlgRow"><SceneModule node={node} onDone={onDone} /></div> // обёртка строки ленты: кружок въезжает снизу, как любое сообщение чата (владелец 2026-12-10)
}

// Карточка в чате в виде ссылки на урок (классы lesson-ref.css), в своём, золотом цвете (.dlgGo): переход в сцену («Отправиться в Микафе», подпись — задание) — у финала без репетиции.
// С репетицией карточек нет (владелец 2026-12-17): выбор панелью внизу и сразу переход (DialogPassage.jsx).
// card — живое состояние карточки от экрана: { ready, locked, caption }; закрытая (locked) — с замком и не нажимается (кафе до урока).
function GoMsg({ msg, onGo, card = null }) {
  const locked = !!card?.locked
  const Icon = locked ? Lock : DoorOpen
  return (
    <div><div className="playerMsgRow dlgRow">
      <div className={`playerMsgBubble playerMsgBubble--text playerMsgBubble--lessonRef dlgGo${locked ? ' is-locked' : ''}`}>
        <button type="button" className="playerLessonRefPreview playerLessonRefPreview--last" onClick={onGo} disabled={locked || card?.ready === false} data-testid="dialog-chat-btn">
          <span className="playerLessonRefBar" />
          <span className="playerLessonRefIconWrap"><Icon size={16} /></span>
          <span className="playerLessonRefBody"><span className="playerLessonRefTitle">{msg.title}</span>{(card?.caption || msg.text) && <span className="playerLessonRefCaption">{card?.caption || msg.text}</span>}</span>
        </button>
      </div>
    </div></div>
  )
}

// Одно сообщение ленты. memo: приход нового сообщения, точки «печатает» и смена панели не перерисовывают уже стоящие (голосовое и кружок получали новые объекты пропсов на каждый рендер чата).
const Row = memo(function Row({ m, voice, srcOf, onGo, card, onDone }) {
  const voiceLine = useMemo(() => (m.kind === 'voice' ? withVoice({ text: m.text }, voice) : null), [m, voice])
  if (m.kind === 'go') return <GoMsg msg={m} onGo={onGo} card={card} />
  if (m.kind === 'circle') return <CircleMsg msg={m} voice={voice} onDone={onDone} />
  if (m.kind === 'report') return <div><DialogReportCard data={m.data} /></div>
  if (m.kind === 'voice') return <DialogChatVoice id={m.id} text={m.text} voiceLine={voiceLine} srcOf={srcOf} onDone={onDone} />
  if (m.kind === 'me') return <div data-me="" data-no-slide="true"><div className="playerMsgRow playerMsgRowRight dlgRow"><div className="playerMsgBubble playerMsgBubble--response">{m.text}</div></div></div>
  return (
    <div>
      <div className="playerMsgRow dlgRow">
        <div className={`playerMsgBubble playerMsgBubble--text${m.kind === 'rules' ? ' dlgBubbleRules' : ''}`}>
          {m.kind === 'rules' ? <DialogRulesCard /> : <p className={`playerText${m.tone ? ` dlgText--${m.tone}` : ''}`}>{m.text}</p>}
        </div>
      </div>
    </div>
  )
})

function DialogChat({ messages, voice = null, srcOf = null, button = null, onGo = null, goReady = true, cards = null, choice = null, waiting = false, onClose = null, quick = false, title = '', teacherName = 'Пит' }) {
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
  // Звук нового сообщения играет сама лента (к посадке пузыря); «картинка»-итог — не пузырь, лента её не озвучивает: тот же звук в тот же момент — отсюда
  useEffect(() => { if (quick || messages[shown - 1]?.kind !== 'report') return undefined; const t = setTimeout(() => playSound('message-in', 'финал-диалог: итог'), MSG_SOUND_AT); return () => clearTimeout(t) }, [shown, quick]) // eslint-disable-line react-hooks/exhaustive-deps -- звук на новое сообщение, а не на смену списка
  const release = useCallback(() => setBusy(false), [])
  const typing = !busy && shown < messages.length
  // Нижняя панель поднимается, когда последнее сообщение уже село (как панели ответа урока): иначе история ехала бы двумя толчками разом — от распорки и от прилетающей строки
  const [landed, setLanded] = useState(shown)
  useEffect(() => { if (landed === shown) return undefined; const t = setTimeout(() => setLanded(shown), quick ? 0 : MSG_SLIDE_MS); return () => clearTimeout(t) }, [shown, landed, quick])
  const idle = !typing && !busy && shown >= messages.length && landed === shown
  const ready = idle && !!button, pick = idle && !!choice
  const spacerH = ready ? PANEL_H : pick ? CHOICE_PAD + CHOICE_ROW_H * choice.options.length : 0
  // Ответ ученика встаёт в ленту в том же кадре, что и уход панели выбора (без своего въезда, data-no-slide): история одним ходом опускается на «панель минус пузырь», а не вниз и тут же вверх
  const upto = !quick && messages[shown]?.kind === 'me' ? shown + 1 : shown
  const shift = useRef(null), lastH = useRef(0), lastMe = useRef(null)
  useLayoutEffect(() => { // распорка встала разом — история доезжает трансформом с того места, где стояла
    let by = spacerH - lastH.current
    lastH.current = spacerH
    const el = shift.current, last = el?.children[el.children.length - 2]
    if (last?.dataset.me != null && last !== lastMe.current) { lastMe.current = last; by += last.offsetHeight + 4 } // + зазор ленты
    if (!by || quick || typeof el?.animate !== 'function' || calm()) return
    el.animate([{ transform: `translateY(${by}px)` }, { transform: 'translateY(0)' }], { duration: SHIFT_MS, easing: SHIFT_EASE })
  }, [spacerH, quick, upto])
  // Звуки интерфейса после репетиции и кафе: звук игры меняет аудиосессию, и sounds.js выбрасывает свои элементы; в уроке он сам пересоздаёт их на ближайшем касании (флаг «урок открыт»),
  // у финала этого флага нет — звук, созданный вне касания, на iPhone стартует с опозданием. Поэтому касание чата делает то же, что касание в уроке (оба вызова повторно ничего не делают).
  const wake = useCallback(e => { if (isMicBusy() || e.target?.closest?.('[data-no-unlock]')) return; preloadSounds(); unlockAudio() }, [])
  const goCard = useMemo(() => ({ ready: goReady, ...cards?.go }), [goReady, cards])
  const rows = useMemo(() => messages.slice(0, upto), [messages, upto])
  return (
    <div className="lessonPlayer dlgChatRoot" data-testid="dialog-chat" onPointerDownCapture={wake}>
      <PlayerTopBar title={title} onClose={onClose ?? (() => {})} teacherName={teacherName} progress={0} />
      <PlayerFeed panelOpen={spacerH > 0}>
        <div className="dlgFeedShift" ref={shift} data-no-slide={quick ? 'true' : undefined}>
          {rows.map(m => <Row key={m.id} m={m} voice={voice} srcOf={srcOf} onGo={onGo} card={m.kind === 'go' ? goCard : null} onDone={release} />)}
          <div className="dlgChatSpacer" style={{ height: spacerH }} aria-hidden="true" />
        </div>
      </PlayerFeed>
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
