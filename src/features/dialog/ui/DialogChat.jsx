import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DoorOpen, Lock } from 'lucide-react'
import PlayerTopBar from '../../player/PlayerTopBar.jsx'
import PlayerFeed, { MSG_SLIDE_MS, MSG_SOUND_AT } from '../../player/PlayerFeed.jsx'
import WaitingDots from '../../player/waiting/WaitingDots.jsx'
import SceneModule from '../../player/modules/scene/SceneModule.jsx'
import DialogRulesCard from './DialogRulesCard.jsx'
import DialogChatVoice from './DialogChatVoice.jsx'
import DialogReportCard from './DialogReportCard.jsx'
import DialogChoice from './DialogChoice.jsx'
import { useChatFinish, useVoiceRelease } from './useChatFinish.js'
import { useDeferredArrival } from '../../player/modules/useDeferredArrival.js'
import { pitCircleData, warmPitCircle } from './pitScene.js'
import { circleInfo, startCircleLog } from './circleLog.js'
import { startCircleMoveLog } from './circleMoveLog.js'
import { createCircleWarm } from './circleWarm.js'
import { useCircleJoin, joinSrcOf, prepareCircleJoin, releaseCircleJoins } from './circleJoin.js'
import { withVoice, circleVoiceLines } from '../dialogVoice.js'
import { typingMs, gapMs, restMs, beforeDotsMs, dotsMs, FIRST_SOUND_WAIT_MS } from './dialogChatPace.js'
import { playSound, preloadSounds, unlockAudio, prepareSoundCopies, soundCtxState, whenSoundReady } from '../../../shared/lib/sounds.js'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { clog, clogReset, chatJournal, micLine, audioLine, startSoundLog } from './chatLog.js'
import { isMicBusy } from '../../../shared/lib/soundQuiet.js'

// Обычный чат с Питом вокруг сцены (до кафе и после) — КОПИЯ чата урока (владелец 2026-12-01): корень `.lessonPlayer`, шапка `PlayerTopBar`, лента `.playerFeed` (новое сообщение внизу), ряды `.playerMsgRow`,
// пузыри `.playerMsgBubble--text`, «печатает» (`WaitingDots`), звук нового сообщения, въезд снизу. Сообщения идут ПО ОЧЕРЕДИ, не шквалом: видео-кружок Пита и голосовые «держат» очередь, пока играют
// (следующее появляется после них); темп — правила чата урока (dialogChatPace.js). Виды: text { text, tone? } | voice { text, bare? } (настоящее голосовое урока — AudioModule, DialogChatVoice; bare — без расшифровки) | circle { lines }
// (настоящий кружок урока — нода `scene` в режиме circle) | rules (схема) | report { data } («картинка»-итог после кафе, DialogReportCard).
// me { text } — ответ ученика пузырём справа. choice — { options: [{ id, text }], onPick(id) }: панель «выбери слово» у нижнего края, когда всё показано (панель и механика урока — DialogChoice.jsx).
// waiting — Пит «печатает», хотя новых сообщений пока нет (после кафе, пока считается итог). Чат один на весь финал: после кафе в него дописываются сообщения разбора.
// onFinishTap — открыть итог урока (финал, PitDialogFinal): кружок досмотрен — сам через паузу или тапом по чату; кружок не запускали / свернули — кнопкой «Итог» (useChatFinish.js). afterScene — идёт разбор после кафе.
// go { title, text } — карточка перехода в сцену прямо в чате (вид ссылки на урок, свой цвет): onGo — тап по ней, goReady — озвучка загружена.
// voice — карта озвучки (dialog.voice, по тексту), srcOf — прогретые файлы; button — { label, onClick, disabled? } панелью у нижнего края, когда всё показано; quick — без пауз (тесты).
const PANEL_H = 84 // место под нижнюю панель с кнопкой: лента держит его распоркой, как распорки панелей ответа в уроке
const BLOCKING = new Set(['circle', 'voice'])
const DOTS_REST_MS = 180 // пауза без точек после того, как сообщение село: уходящие точки успевают исчезнуть (WaitingDots: 150 мс)
// Механика ленты — САМА лента урока (PlayerFeed.jsx), а не её подобие (жалоба владельца 2026-12-19: «в чате лаги, в чате урока их нет»): новая строка летит снизу, история едет одним слоем (FLIP на трансформе,
// раньше она прыгала на высоту сообщения одним кадром), звук «новое сообщение» — её же таймером к моменту посадки пузыря (раньше — в кадре вставки, вместе с монтированием), далёкие строки заморожены.
// Ей нужно то же устройство ленты, что в уроке: каждая строка `.playerMsgRow` — в своей обёртке, соседи обёрток — прошлые сообщения (по ним она меряет толчок истории).
// Распорка под нижнюю панель меняет высоту РАЗОМ, как распорки панелей урока; движение истории играет трансформ обёртки строк (.dlgFeedShift) — анимации высоты (раскладка всей ленты каждый кадр) нет.
const SHIFT_MS = 280, SHIFT_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const calm = () => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false } }

// srcOf — прогретая озвучка (blob): реплики кружка играют из памяти, как голосовые (раньше кружок её не получал, и первая реплика шла по сети — тишина после тапа и буферизация посреди реплики)
function CircleMsg({ msg, voice, srcOf = null, onDone: release }) { // release(id) — очередь чата свободна
  const fin = useRef(false)
  const onDone = useCallback(() => { if (fin.current) return; fin.current = true; release(msg.id) }, [release, msg.id]) // один раз: запасной таймер досмотренного кружка не снимал бы «занято» со следующего голосового
  // Нода кружка зависит от СОДЕРЖАНИЯ реплик (текст, файл, длина), а не от ссылок на msg / voice: карта озвучки догружается из настроек уже при открытом чате, а сообщения разбора
  // пересобираются на каждый рендер экрана уроков (finalTicket — новый объект) — кружок получал новую сцену, режиссёр пересоздавался и обрывал играющую реплику (стенд: «режиссёр уничтожен (был playing 0)»)
  const fresh = circleVoiceLines(msg.lines, voice) // один кружок — один файл (circleText.js); пока цельного нет — реплики со старыми файлами
  const sig = fresh.map(l => `${l.text}|${l.audio ?? ''}|${l.duration ?? ''}|${(l.words ?? l.mouth)?.length ?? 0}`).join('\n')
  const lines = useMemo(() => fresh, [sig]) // eslint-disable-line react-hooks/exhaustive-deps -- по содержанию, см. выше
  // Переходный путь (circleJoin.js, пока кружок не переозвучен целиком): реплики склеены заранее — кружок играет одну реплику без стыков. Склейка ещё не готова / не удалась — играет по отдельным файлам.
  // После первого тапа состав не меняется: поспевшая во время игры склейка не пересоздаёт сцену (иначе режиссёр оборвал бы реплику)
  const joined = useCircleJoin(lines, srcOf)
  const one = useMemo(() => (joined ? [joined] : null), [joined])
  const [locked, setLocked] = useState(null)
  const play = locked?.sig === sig ? locked.lines : one ?? lines
  const src = useCallback(u => joinSrcOf(u) ?? srcOf?.(u) ?? null, [srcOf])
  const node = useMemo(() => ({ id: `dlg-${msg.id}`, type: 'scene', typeData: { scene: pitCircleData(play) } }), [msg.id, play])
  useEffect(() => { const queued = warmPitCircle(lines, srcOf); clog('circ', { ...circleInfo(msg.id, play, src), ...(play.length === 1 && msg.lines.length > 1 ? { одинФайл: play === one ? 'склейка' : 'свой' } : {}), докачка: queued }) }, [msg.id, msg.lines.length, lines, play, one, src, srcOf]) // журнал: что известно о файлах кружка до тапа; непрогретое — качаем, пока он ждёт тапа
  // Файл запускается на общем <audio> без звука прямо в тапе (circleWarm.js): холодный старт файла на iPhone идёт с момента тапа, а не с пуска режиссёра
  const warm = useMemo(() => createCircleWarm({ url: play[0]?.audio ?? null, srcOf: src }), [play, src])
  const before = useCallback(e => { setLocked(l => (l?.sig === sig ? l : { sig, lines: play })); warm.tapBefore(e.currentTarget.querySelector('.playerSceneCircle')?.dataset.status) }, [warm, sig, play])
  // clockRing — кольцо по часам звука (владелец 2026-12-24: «от начала аудио до конца, не останавливаясь»); freezeIdle — до тапа стоп-кадр без анимаций («Пит не шевелится, пока не нажали»);
  // retryShortLine — реплика, не прозвучавшая из-за сбоя элемента, запускается заново
  return <div className="dlgRow" onClickCapture={before} onClick={warm.tapAfter}><SceneModule node={node} audioSrcOf={warm.srcOf} clockRing freezeIdle retryShortLine oneLine overlayExpand onDone={onDone} /></div> // обёртка строки ленты: кружок въезжает снизу, как любое сообщение чата (владелец 2026-12-10)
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

// Ответ ученика. Своего въезда от ленты у него нет (data-no-slide): после выбора в панели он встаёт в ленту НЕВИДИМЫМ тем же кадром, что закрывается панель (раскладка сразу конечная),
// и въезжает снизу, когда история встала, — отложенный приход ответа урока (useDeferredArrival.js); звук дал сам тап по варианту.
function MeMsg({ text, arriving }) {
  const rows = useRef([])
  useDeferredArrival(arriving, rows, { silent: true })
  return <div data-no-slide="true"><div ref={el => { rows.current[0] = el }} className={`playerMsgRow playerMsgRowRight dlgRow${arriving ? ' playerMsgRowArriving' : ''}`}><div className="playerMsgBubble playerMsgBubble--response">{text}</div></div></div>
}

// Одно сообщение ленты. memo: приход нового сообщения, точки «печатает» и смена панели не перерисовывают уже стоящие (голосовое и кружок получали новые объекты пропсов на каждый рендер чата).
const Row = memo(function Row({ m, voice, srcOf, onGo, card, onDone, arriving = false, place = null }) {
  const voiceLine = useMemo(() => (m.kind === 'voice' ? withVoice({ text: m.text }, voice) : null), [m, voice])
  const heard = useCallback(() => onDone(m.id), [onDone, m.id])
  if (m.kind === 'go') return <GoMsg msg={m} onGo={onGo} card={card} />
  if (m.kind === 'circle') return <CircleMsg msg={m} voice={voice} srcOf={srcOf} onDone={onDone} />
  if (m.kind === 'report') return <div><DialogReportCard data={m.data} /></div>
  if (m.kind === 'voice') return <DialogChatVoice id={m.id} text={m.text} bare={!!m.bare} voiceLine={voiceLine} srcOf={srcOf} onDone={heard} />
  if (m.kind === 'me') return <MeMsg text={m.text} arriving={arriving} />
  return (
    <div>
      <div className="playerMsgRow dlgRow">
        <div className={`playerMsgBubble playerMsgBubble--text${m.kind === 'rules' ? ' dlgBubbleRules' : ''}`}>
          {m.kind === 'rules' ? <DialogRulesCard place={place} /> : <p className={`playerText${m.tone ? ` dlgText--${m.tone}` : ''}`}>{m.text}</p>}
        </div>
      </div>
    </div>
  )
})

function DialogChat({ messages, voice = null, srcOf = null, button = null, onGo = null, goReady = true, cards = null, choice = null, waiting = false, onClose = null, onFinishTap = null, afterScene = false, quick = false, title = '', teacherName = 'Пит', admin = false, dialogId = '', place = null, history = 0, onSettled = null }) { // history — столько сообщений при открытии уже показаны (чекпойнт); onSettled — всё показано и доиграло
  const [start] = useState(() => (quick ? messages.length : Math.min(history, messages.length)))
  const [shown, setShown] = useState(start)
  const [busyId, setBusy] = useState(null) // id кружка / голосового, которое держит очередь
  const busy = busyId !== null
  const rootRef = useRef(null)
  const [dotsFor, setDotsFor] = useState(-1) // для какого по счёту шага уже идут точки «печатает»
  const [panelFor, setPanelFor] = useState(start || -1) // после какого по счёту сообщения панель выбора уже можно поднимать (точки перед ней отыграли)
  const next = messages[shown]
  const typing = !busy && !!next
  const toPanel = !busy && !next && !!choice && panelFor !== shown // панель выбора — как следующая нода урока: после последнего сообщения точки, потом подъём
  // Нижняя панель с кнопкой поднимается, когда последнее сообщение уже село: иначе история ехала бы двумя толчками разом — от распорки и от прилетающей строки
  const [landed, setLanded] = useState(shown)
  useEffect(() => { if (landed === shown) return undefined; const t = setTimeout(() => setLanded(shown), quick ? 0 : MSG_SLIDE_MS); return () => clearTimeout(t) }, [shown, landed, quick])
  const idle = !typing && !busy && !next && landed === shown
  const waitDots = waiting && idle
  const settled = idle && shown === messages.length && shown > 0
  useEffect(() => { if (settled) onSettled?.() }, [settled, onSettled])
  if (waitDots && dotsFor !== shown) setDotsFor(shown) // ждём итог: эти же точки продолжатся перед его первым сообщением — без гашения и второго звука «печатает»
  const dotsOn = waitDots || ((toPanel || (typing && next.kind !== 'me')) && dotsFor === shown)
  const hadChoiceLog = useRef(false)
  const shownAt = useRef(0) // когда пришло последнее сообщение
  useLayoutEffect(() => { shownAt.current = performance.now() }, [shown])
  const dots = useRef({ step: -1, at: 0 }) // с какого момента точки идут для текущего шага
  useEffect(() => { dots.current = dotsOn ? { step: shown, at: performance.now() } : { step: -1, at: 0 } }, [dotsOn, shown])
  // Точки показываются, когда звук «печатает» готов (без AudioContext холодный <audio> на iPhone стартует 0,7–4 с), но не дольше FIRST_SOUND_WAIT_MS; опоздавший звук потом не играет (soundGate.js)
  const wantsDots = !busy && (next ? next.kind !== 'me' : toPanel)
  const [armed, setArmed] = useState(-1)
  const [until, setUntil] = useState(0) // до какого performance.now() продержатся точки: столько же повторяется их звук
  useEffect(() => {
    if (quick || !wantsDots) return undefined
    let live = true
    const go = () => { if (live) setArmed(shown) }
    const t = setTimeout(go, FIRST_SOUND_WAIT_MS)
    const asked = performance.now()
    whenSoundReady('typing-1').then(() => { const ms = Math.round(performance.now() - asked); if (live && ms > 100) clog('sound', `typing-1 был готов через ${ms} мс`); go() })
    whenSoundReady('message-in') // элемент «сообщение пришло» грузится, пока идут точки (без ожидания)
    return () => { live = false; clearTimeout(t) }
  }, [shown, wantsDots, quick])
  useEffect(() => {
    if (quick || busy || (!next && !toPanel) || (wantsDots && armed !== shown)) return undefined
    // Точки гаснут с приходом сообщения и возвращаются, только когда оно село (владелец 2026-12-21: «двойной звук точек»): раньше они гасли и тем же кадром включались снова — второй звук «печатает» и рывок анимации
    const settle = shown > 0 && next?.kind !== 'me' ? Math.max(0, MSG_SLIDE_MS + DOTS_REST_MS - (performance.now() - shownAt.current)) : 0
    const on = dots.current.step === shown
    const gap = on ? 0 : Math.max(settle, next ? beforeDotsMs(gapMs(next, messages[shown - 1]), performance.now() - shownAt.current) : 0)
    const waited = on ? performance.now() - dots.current.at : 0
    const length = restMs(next ? typingMs(next, shown === 0, messages[shown - 1]) : dotsMs(messages[shown - 1]), waited)
    const d = setTimeout(() => { setDotsFor(shown); setUntil(performance.now() + length) }, gap)
    const t = setTimeout(() => {
      if (!next) { setPanelFor(shown); return }
      setShown(n => n + 1)
      if (BLOCKING.has(next.kind)) setBusy(next.id)
    }, gap + length)
    return () => { clearTimeout(d); clearTimeout(t) }
  }, [shown, busy, next, toPanel, messages, quick, armed, wantsDots])
  // Звук нового сообщения играет сама лента (к посадке пузыря); «картинка»-итог — не пузырь, лента её не озвучивает: тот же звук в тот же момент — отсюда
  useEffect(() => { if (quick || messages[shown - 1]?.kind !== 'report') return undefined; const t = setTimeout(() => playSound('message-in', 'финал-диалог: итог'), MSG_SOUND_AT); return () => clearTimeout(t) }, [shown, quick]) // eslint-disable-line react-hooks/exhaustive-deps -- звук на новое сообщение, а не на смену списка
  useEffect(() => { if (!quick) prepareSoundCopies(['typing-1', 'message-in']) }, [quick]) // и отсюда: финал, открытый мимо экрана запуска (повторный визит)
  // Журнал чата (chatLog.js): что появилось и что прозвучало — по времени; уходит кнопкой «📤» (админ)
  useEffect(() => { clogReset({ id: dialogId, messages: messages.length }); clog('mic', micLine()); const stopCircle = startCircleLog(); const stopMove = startCircleMoveLog(); const off = startSoundLog(); return () => { off(); stopCircle(); stopMove(); releaseCircleJoins() } }, []) // eslint-disable-line react-hooks/exhaustive-deps -- один раз на чат
  useEffect(() => { for (const m of messages) if (m.kind === 'circle') prepareCircleJoin(circleVoiceLines(m.lines, voice), srcOf) }, [messages, voice, srcOf]) // переходное: кружки без цельного файла склеиваются заранее, ещё до своего появления в ленте
  useEffect(() => { clog('dots', dotsOn ? `показаны (шаг ${shown}${waitDots ? ', ждём итог' : toPanel ? ', перед панелью' : ''})` : 'скрыты') }, [dotsOn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const m = messages[shown - 1]; if (m) clog('msg', { n: shown, kind: m.kind, text: String(m.text ?? m.title ?? '').slice(0, 40), busy: BLOCKING.has(m.kind), ctx: soundCtxState(), mic: micLine() }) }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (shown > 0) clog('busy', busy ? 'кружок / голосовое играет' : 'доиграло — очередь свободна') }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps
  const release = useCallback(id => setBusy(b => (b === id ? null : b)), []) // по id: дослушанное позже голосовое не освобождает очередь, занятую следующим кружком
  useVoiceRelease(rootRef, afterScene && busyId === 'back' ? busyId : null, release)
  const last = messages[messages.length - 1]
  const finishBtn = useChatFinish(rootRef, { onFinish: onFinishTap, done: idle && !waiting && messages.length > 0, lastCircle: !quick && shown === messages.length && last?.kind === 'circle' && busyId === last.id ? last.id : null })
  const action = finishBtn ? { label: 'Итог', onClick: onFinishTap } : button
  const ready = finishBtn || (idle && !!button)
  const pick = !busy && !next && !!choice && panelFor === shown
  useEffect(() => { if (hadChoiceLog.current !== pick) { hadChoiceLog.current = pick; clog('panel', pick ? 'панель выбора поднята' : 'панель выбора убрана') } }, [pick])
  const spacerH = ready ? PANEL_H : 0
  // Ответ ученика встаёт в ленту в том же кадре, что и уход панели выбора: история одним ходом опускается на «панель минус пузырь», а не вниз и тут же вверх
  const upto = !quick && next?.kind === 'me' ? shown + 1 : shown
  const [meHold, setMeHold] = useState(false) // ответ уже в ленте, но невидим: ждёт, пока панель уйдёт и история встанет
  const showMe = useCallback(() => setMeHold(false), [])
  useEffect(() => { if (!meHold) return undefined; const t = setTimeout(showMe, 700); return () => clearTimeout(t) }, [meHold, showMe]) // запасной выход: ответ не остаётся невидимым
  const onPick = choice?.onPick
  const pickOne = useCallback(id => { setMeHold(true); onPick?.(id) }, [onPick])
  const [hadChoice, setHadChoice] = useState(!!choice)
  if (choice && !hadChoice) setHadChoice(true)
  const shift = useRef(null), lastH = useRef(0)
  useLayoutEffect(() => { // распорка под кнопку встала разом — история доезжает трансформом с того места, где стояла
    const by = spacerH - lastH.current
    lastH.current = spacerH
    const el = shift.current
    if (!by || quick || typeof el?.animate !== 'function' || calm()) return
    el.animate([{ transform: `translateY(${by}px)` }, { transform: 'translateY(0)' }], { duration: SHIFT_MS, easing: SHIFT_EASE })
  }, [spacerH, quick])
  // Звуки интерфейса после репетиции и кафе: звук игры меняет аудиосессию, и sounds.js выбрасывает свои элементы; в уроке он сам пересоздаёт их на ближайшем касании (флаг «урок открыт»),
  // у финала этого флага нет — звук, созданный вне касания, на iPhone стартует с опозданием. Поэтому касание чата делает то же, что касание в уроке (оба вызова повторно ничего не делают).
  const wake = useCallback(e => { clog('tap', { на: String(e.target?.closest?.('button')?.dataset?.testid ?? e.target?.className ?? '').slice(0, 40), micBusy: isMicBusy(), ctx: soundCtxState(), mic: micLine(), audio: audioLine() }); if (isMicBusy() || e.target?.closest?.('[data-no-unlock]')) return; const had = soundCtxState(); preloadSounds(); unlockAudio(); if (had == null) clog('audio', { звуки: `AudioContext звуков создан этим касанием (${soundCtxState()})`, сейчас: audioLine() }) }, []) // после выхода из репетиции / кафе контекста нет (chatAudioBack.js) — создаётся здесь
  // Контекст звуков на iPhone запускается только в КОНЦЕ касания (touchend / click), а не на pointerdown: созданный в wake он оставался suspended, и каждый усиленный звук («печатает») ждал
  // запуска 300 мс и уходил в <audio> — точки шли, а звук раздавался позже, под приход сообщения (владелец 2026-12-25; журналы чата v3.3.580–582: «sounds suspended 2 мин»). В уроке так же (sounds.js, armGesture)
  const wakeEnd = useCallback(e => { if (isMicBusy() || e.target?.closest?.('[data-no-unlock]')) return; const had = soundCtxState(); unlockAudio(); if (had && had !== 'running') setTimeout(() => clog('audio', { звуки: `контекст звуков после конца касания: ${had} → ${soundCtxState()}` }), 250) }, [])
  // Разбор показан, кружок досмотрен — тап по чату открывает итог урока (мимо шапки, кнопок и кружка: стрелка выхода, ▶ голосового и повтор кружка работают как обычно); data-over — метка этого состояния для стенда
  const over = !!onFinishTap && idle && !waiting && messages.length > 0
  const tapEnd = useCallback(e => { if (!e.target?.closest?.('.playerTopBar, .playerMsgRowCircle, button, a')) onFinishTap?.() }, [onFinishTap])
  const goCard = useMemo(() => ({ ready: goReady, ...cards?.go }), [goReady, cards])
  const rows = useMemo(() => messages.slice(0, upto), [messages, upto])
  return (
    <div ref={rootRef} className="lessonPlayer dlgChatRoot" data-testid="dialog-chat" data-over={over ? '' : undefined} onPointerDownCapture={wake} onTouchEndCapture={wakeEnd} onClickCapture={wakeEnd} onClick={over ? tapEnd : undefined}>
      <PlayerTopBar title={title} onClose={onClose ?? (() => {})} teacherName={teacherName} progress={0} />
      <PlayerFeed panelOpen={spacerH > 0 || pick}>
        <div className="dlgFeedShift" ref={shift} data-no-slide={quick ? 'true' : undefined}>
          {rows.map((m, i) => <Row key={m.id} place={place} m={m} voice={voice} srcOf={srcOf} onGo={onGo} card={m.kind === 'go' ? goCard : null} onDone={release} arriving={meHold && m.kind === 'me' && i === rows.length - 1} />)}
          <div className="dlgChatSpacer" style={{ height: spacerH }} aria-hidden="true" />
        </div>
      </PlayerFeed>
      {admin && <SendLogButton className="dlgChatLogBtn" label="📤" title="Журнал чата в GitHub" prefill={`[финал ${dialogId}, чат]`} send={(comment, opts) => sendLogs({ comment, ...opts, journal: chatJournal() })} data-no-unlock="" data-testid="dialog-chat-log" />}
      <WaitingDots visible={dotsOn} soundUntil={waitDots ? Infinity : until} />
      {hadChoice && <DialogChoice choice={choice} open={pick} onPick={pickOne} onReveal={showMe} />}
      <div className={`dlgChatPanel${ready ? ' is-on' : ''}`}>
        {action && <button type="button" className="dlgChatBtn" disabled={!ready || action.disabled} onClick={e => { e.stopPropagation(); action.onClick() }} data-testid="dialog-chat-btn">{action.label}</button>}
      </div>
    </div>
  )
}

export default memo(DialogChat)
