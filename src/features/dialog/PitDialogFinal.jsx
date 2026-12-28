import { leaveGameMic, shutAllMics } from '../../shared/lib/gameMicLeave.js'
import { gameMicAlive } from '../../shared/lib/gameMic.js'
import { pillWin } from './ui/bellSound.js'
import { clog, audioLine } from './ui/chatLog.js'
import { soundCtxState } from '../../shared/lib/sounds.js'
import { backToChatAudio } from './ui/chatAudioBack.js'
import { listWordMemory } from '../../shared/api/memoryApi.js'
import { weakWordsOf } from './lesson/weakWords.js'
import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { installGameAudioLife } from '../../shared/lib/gameAudioLife.js'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import { useDialogEnd } from './ui/useDialogEnd.js'
import { NO_CHECKPOINT } from './checkpoint/finalCheckpoint.js'
import { finalSummaryProps } from './ui/finalSummary.js'
import { introMessages, outroMessages, backMessage, goMessage, departLabel } from './ui/dialogChatText.js'
import DialogPassage from './ui/DialogPassage.jsx'
import LessonWrap from './ui/LessonWrap.jsx'
import { buildStats } from './ui/dialogStats.js'
import { loadDialogVoice } from './dialogVoiceStore.js'
import { useVoiceWarm } from './ui/useVoiceWarm.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import PitLesson from './lesson/PitLesson.jsx'
import { lessonOf, lessonVoiceLines } from './lesson/lessonScript.js'
import { collectVoiceLines } from './dialogVoice.js'
import { pruneVoice } from './dialogVoiceInherit.js'
import { lessonText, placeNames } from './data/dialogNames.js'
import { migrateDialog } from './data/migrateDialog.js'
import { dialogSound } from './ui/dialogSound.js'
import { unlockSceneAudio } from '../scene/v2/sceneAudioUnlock.js'
import LessonSummary from '../player/LessonSummary.jsx'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

const DIVE_MS = 500 // нырок Пита при выходе из репетиции стрелкой
const EXIT_MS = 420 // сцена кафе растворяется в чат (dialog-passage.css .dlgSceneIn.is-out — то же число)
export const PICK_MS = 700 // пауза между выбором «репетиция / кафе» и переходом: сообщение ученика успевает появиться в чате
const CARDS_OFF = { go: { ready: false } } // после кафе карточка перехода не нажимается; один объект — чат (memo) не перерисовывается на каждый рендер финала

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01, начало — 2026-12-17): обычный чат — кружок Пита (похвала, нужда, задача), вопрос, выбором, пройти репетицию (lesson/, без Мии) или сразу в кафе, и присылает карточку
// репетиции либо «Отправиться в Микафе» с заданием → сцена (DialogScreen) → ТОТ ЖЕ чат: Пит разбирает пройденное (голосовое без текста → «картинка»-итог → кружок); кружок досмотрен — тап по чату открывает
// итог урока, тот же, что у чат-плеера (player/LessonSummary.jsx: полоса XP, «Закрыть»); его «Закрыть» и стрелка в шапке зовут onSummaryClose (отметки прохождения и закрытие, как у чат-плеера) — один раз,
// экран после этого снят. Сам итог ничего не начисляет. Закрытие крестиком до конца (onClose) ничего не начисляет. Начисления (XP, билет — dialogFinish.js) считаются при выходе из сцены.
// Админу — кнопки лога и «что сказать»; onDone(summary, log) — наружу (админский тест). finalTicket — { moduleId } у финала модуля залогиненного не-Pro, иначе null.
export default function PitDialogFinal({ dialog: source, lessonId, finalTicket = null, moduleId = null, onClose, onSummaryClose, onDone = null, lessonXp = 0, checkpoint = NO_CHECKPOINT }) { // checkpoint — с чего начинать и куда писать (checkpoint/); даётся один раз при входе // moduleId — модуль финала: по нему пишутся визиты (первый — сам финал, повторные — dialog.visit 2 / 3 из «Моей памяти», revisit/)
  const { isRealAdmin } = useAdmin()
  const given = useMemo(() => migrateDialog(source), [source]) // копии старого формата получают свои тексты (data/migrateDialog.js)
  const labels = useMemo(() => lessonText(given), [given])
  const place = useMemo(() => placeNames(given), [given])
  // Озвучка: вшитая в урок карта (script.pitDialog.voice) + свежая из настроек приложения (её пишет админский блок «Озвучить»): настройки главнее — озвучили ПОСЛЕ записи диалога
  // в финал, а урок не перезаписывали (по журналу с iPhone, v3.3.410: «нет файла» у всех реплик — в уроке лежала пустая карта). Кнопка перехода в сцену ждёт загрузку (не дольше 4 с).
  const [voice, setVoice] = useState(given.voice ?? {})
  const [voiceReady, setVoiceReady] = useState(false)
  useEffect(() => {
    let live = true
    const wait = setTimeout(() => { if (live) setVoiceReady(true) }, 4000)
    loadDialogVoice(given).then(m => { if (live) { setVoice({ ...(given.voice ?? {}), ...m }); setVoiceReady(true) } })
    return () => { live = false; clearTimeout(wait) }
  }, [given])
  const dialog = useMemo(() => ({ ...given, voice }), [given, voice])
  const lessonUrls = useMemo(() => lessonVoiceLines(given).map(l => voice[l.key]?.url).filter(Boolean), [given, voice])
  const warm = useMemo(() => pruneVoice(voice, collectVoiceLines(given).map(l => l.key)), [given, voice]) // прогреваются только реплики ЭТОГО диалога: записи, оставшиеся в карте от другого финала или от убранных реплик, не качаются
  const { srcOf } = useVoiceWarm(warm, lessonUrls) // файлы озвучки скачиваются, пока идёт чат перед сценой: реплики играют сразу, без секунды ожидания (журнал v3.3.411)
  const [{ entry, save }] = useState(() => checkpoint)
  const [stage, setStage] = useState(entry.stage) // intro → scene → exit (сцена растворяется) → outro
  const [finish, setFinish] = useState(false) // итог урока поверх чата: разбор досмотрен (сам через паузу, тап, кнопка «Итог» или стрелка)
  const { result, finish: endScene, paid, retry, retrying, tries } = useDialogEnd({ dialog: given, lessonId, finalTicket, moduleId, lessonXp, checkpoint })
  // Репетиция (lesson/) и путь в кафе (владелец 2026-12-17): после кружка и вопроса Пита — выбор панелью внизу. Карточек-ссылок в чате нет: «Порепетировать» — Пит выскакивает поверх чата,
  // чат растворяется, проявляется репетиция; «Сразу в кафе» — на весь экран «Отправляемся в Микафе» с короткой загрузкой, сцена входит лёгким наездом (ui/DialogPassage.jsx).
  // После репетиции Пит пишет, как прошло, и выбор появляется снова. Из развилки репетиции («Сразу в кафе» после первого прохода) — тот же переход в кафе, минуя чат. У финала без репетиции — как раньше, карточка перехода (тап по ней — тот же переход в кафе). XP за репетицию нет.
  const lesson = useMemo(() => lessonOf(given), [given])
  const [weak, setWeak] = useState(undefined) // неокрепшие слова из «Моей памяти» — репетиция выделяет их вторым приоритетом (lesson/weakWords.js); грузятся один раз, пока идёт чат
  useEffect(() => { if (!lesson) return undefined; let live = true; listWordMemory().then(r => { if (live) setWeak(weakWordsOf(r)) }).catch(() => {}); return () => { live = false } }, [lesson])
  const [picks, setPicks] = useState(entry.picks) // что выбрано и чем кончились репетиции — сообщениями в ленту
  const [lessonOn, setLessonOn] = useState(null) // идёт репетиция: { ready, shown } — промис «звук запущен» (жест касания по выбору); shown — переход отыграл, репетиция видна
  const [resume, setResume] = useState(entry.resume) // с какого шага продолжать репетицию: { step, picks } (PitLesson.onClose)
  const [lessonDone, setLessonDone] = useState(entry.lessonDone) // репетиция пройдена (по чекпойнту) — предлагается только кафе
  const [paused, setPaused] = useState(entry.paused) // ушли из репетиции стрелкой: выбор «Продолжить репетицию» / «К Мии в кафе»
  const [pass, setPass] = useState(null) // идёт переход: 'lesson' | 'cafe'
  const say = useCallback((kind, text) => setPicks(p => [...p, { id: `p${p.length}`, kind, text }]), [])
  const [stale, setStale] = useState(false) // страница возвращалась из фона при идущей репетиции / сцене: звук ждёт касания (dialogSound.onStale)
  useEffect(() => dialogSound.onStale(setStale), [])
  const [leaving, setLeaving] = useState(false) // выбор сделан: ответ ученика успевает встать в чат, переход начинается через PICK_MS (владелец 2026-12-20)
  const leave = useCallback(kind => { setLeaving(true); setTimeout(() => { setLeaving(false); setPass(kind) }, PICK_MS) }, [])
  const startLesson = useCallback(() => { // СИНХРОННО в касании: звук сцен, звук и микрофон игры (как звонок в кафе)
    unlockSceneAudio()
    const srcs = lessonVoiceLines(given).map(l => voice[l.key]?.url).filter(Boolean).map(u => srcOf(u) ?? u).filter(u => String(u).startsWith('blob:'))
    const sound = dialogSound.begin({ srcs })
    setLessonOn({ ready: Promise.all([sound, new Promise(r => setTimeout(r, 1100 + PICK_MS))]).then(([v]) => v), shown: false }) // Пит начинает говорить, когда переход отыграл
    leave('lesson')
  }, [given, voice, srcOf, leave])
  const backRef = useRef(false) // вышли стрелкой: этот нырок Пита — не в кафе
  const [under, setUnder] = useState(false) // экран загрузки кафе стоит под растворяющейся репетицией
  const onDive = useCallback(() => { if (backRef.current) return false; setUnder(true); setPass('cafe'); return true }, [])
  const endLesson = useCallback(res => {
    backRef.current = !res?.done
    if (res?.done) { dialogSound.end(); setLessonDone(true); save({ stage: 'cafe', lessonDone: true, resume: null }); setPass('cafe'); return } // репетиция пройдена (одна волна, владелец 2026-12-18): Пит сказал «пошли за пиццей» — сразу переход в кафе; репетиция стоит под переходом, пока он не закроет экран
    backToChatAudio('репетиция на паузе') // стрелка «назад» — касание: микрофон закрыт по-настоящему, звуки чата созданы заново (ui/chatAudioBack.js)
    const at = { step: res?.step ?? 0, picks: res?.picks ?? {}, tr: res?.tr }
    setResume(at)
    save({ stage: 'chat', resume: at })
    setPaused(true)
    setTimeout(() => { setLessonOn(null); say('text', labels.paused) }, DIVE_MS) // Пит успевает нырнуть вниз (PitLesson), потом репетиция снимается и чат «печатает» — уже на виду (владелец 2026-12-23: «звук точек слышу, а чата ещё не вижу»)
  }, [say, save, labels])
  const onStep = useCallback(at => save({ stage: 'lesson', resume: at }), [save])
  const pick = useCallback(id => { clog('pick', id); pillWin(); /* звук выбора один для обоих путей (владелец 2026-12-23), синтезом: файл интерфейса на iPhone запаздывал */ say('me', id === 'lesson' ? (paused ? labels.resumeLesson : labels.pickLesson) : (paused || lessonDone ? labels.resumeCafe : labels.pickCafe)); if (id === 'lesson') startLesson(); else leave('cafe') }, [say, startLesson, paused, lessonDone, leave, labels])
  const arrive = useCallback(() => { if (pass === 'cafe') { save({ stage: 'cafe' }); setStage('scene'); setLessonOn(null) } else setLessonOn(l => (l ? { ...l, shown: true } : l)) }, [pass, save])
  const passEnd = useCallback(() => { setPass(null); setUnder(false) }, [])
  useEffect(() => { // журнал чата 2026-12-23: «игровой поток ЖИВ И ВКЛЮЧЁН» с первой секунды чата — точка микрофона горит, кружок Пита молчит. Открывал его тап «Начать» (теперь micAccess.confirmMicForDialog); здесь — страховка
    const line = () => ({ ctxЗвуков: soundCtxState(), сейчас: audioLine() })
    clog('audio', { вход: 'в финал', ...line() })
    if (gameMicAlive()) { clog('mic', 'финал открыт с живым потоком прошлой игры — закрываем по-настоящему'); shutAllMics('финал открыт: остался поток прошлой игры', { onReset: () => clog('audio', { вход: 'после сброса', ...line() }) }) }
  }, [])
  useEffect(() => { installGameAudioLife() }, []) // слежение за уходом в фон — с открытия финала, а не с первого звонка: иначе звонок после возврата из фона доверял «живому» на вид, но немому звуку (журнал владельца 2026-12-10: «нет звука и микрофон не работает»)
  useEffect(() => () => { dialogSound.end(); leaveGameMic('финал закрыт') }, []) // выход из финала — штатный выход из игры: через 2 с микрофон закрывается по-настоящему и аудиосессия сбрасывается (gameMicLeave.js)
  const ticket = !!finalTicket?.moduleId // объект finalTicket новый на каждый рендер — в зависимости берём только «даёт ли билет»
  const head = useMemo(() => ({ start: introMessages(dialog, { ticket }), go: lesson ? [] : [goMessage(dialog)] }), [dialog, lesson, ticket]) // отдельно от picks: выбор ученика не пересоздаёт сообщения вступления (кружок Пита получал новую ноду и перерисовывался)
  const intro = useMemo(() => [...head.start, ...picks, ...head.go], [head, picks])
  const choice = useMemo(() => (lesson && !lessonOn && !pass && !leaving ? { options: [...(lessonDone ? [] : [{ id: 'lesson', text: paused ? labels.resumeLesson : labels.pickLesson }]), { id: 'cafe', text: paused || lessonDone ? labels.resumeCafe : labels.pickCafe }], onPick: pick } : null), [lesson, lessonOn, pass, pick, paused, leaving, lessonDone, labels])
  const settled = useCallback(() => { if (stage === 'intro') save({ seen: true, picks }) }, [stage, picks, save]) // чат доиграл до конца — при следующем входе он сразу историей
  const [history] = useState(() => (entry.history ? head.start.length + entry.picks.length + head.go.length + (entry.unpaid ? 1 : 0) : 0)) // +1 — голосовое «вернулись» у неподтверждённого итога
  const sceneDone = useCallback((summary, log) => {
    onDone?.(summary, log)
    setStage('exit') // плавный выход: микрофон и звуки уже переключены в касании по пицце (DialogScreen onTake)
    endScene(summary, log)
  }, [onDone, endScene])
  useEffect(() => { if (stage !== 'exit') return undefined; const t = setTimeout(() => setStage('outro'), EXIT_MS); return () => clearTimeout(t) }, [stage]) // чат «печатает», только когда уже виден
  // Голосовое «вернулись» от итога не зависит — идёт сразу по возвращении в чат, пока сервер считает начисления (раньше чат ждал итог с точками «печатает», потом точки гасли и шли второй раз);
  // объект один на весь разбор: приход итога не пересоздаёт уже играющее голосовое. Остальное (сводка, кружок) дописывается, когда итог готов.
  const back = useMemo(() => backMessage(dialog), [dialog])
  const outro = useMemo(() => (stage !== 'outro' ? [] : !result ? [back] : [back, ...outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }).slice(1)]), [stage, back, result, finalTicket, dialog])
  // Чат ОДИН на весь финал (владелец 2026-12-10: «вернуться в тот же чат, та же история»): на время сцены он спрятан, после кафе в ту же ленту дописывается разбор
  // (голосовое → «картинка»-итог → кружок). Кружок досмотрен — итог урока открывается сам (как у обычного урока); не запускали — внизу кнопка «Итог». Стрелка с готовым итогом открывает его,
  // пока итога нет или начисления не дошли — просто выходит (onClose, без отметки «пройдено»).
  const before = stage === 'intro'
  const openFinish = useCallback(() => setFinish(true), [])
  const messages = useMemo(() => [...intro, ...outro], [intro, outro])
  const goCafe = useCallback(() => setPass('cafe'), [])
  return (
    <div className="dlgFinal">
      <div style={{ display: stage === 'scene' ? 'none' : 'contents' }}>
        <DialogChat admin={isRealAdmin} dialogId={dialog.id ?? ''} messages={messages} voice={voice} srcOf={srcOf} title={dialog.title} place={place} onGo={goCafe} goReady={voiceReady && !pass} cards={before ? null : CARDS_OFF}
          choice={before ? choice : null} waiting={stage === 'outro' && !result} onFinishTap={result && !finish ? openFinish : null} onClose={!before && result && !paid.failed ? openFinish : onClose} afterScene={!before} history={history} onSettled={settled} />
      </div>
      {before && lessonOn && <LessonWrap hidden={!lessonOn.shown} onDive={onDive}><PitLesson shown={lessonOn.shown && !pass} lesson={lesson} weakWords={weak} resume={resume} voice={voice} srcOf={srcOf} ready={lessonOn.ready} admin={isRealAdmin} dialogId={dialog.id ?? ''} onDone={endLesson} onClose={endLesson} onStep={onStep} /></LessonWrap>}
      {(stage === 'scene' || stage === 'exit') && <div className={`dlgSceneIn${stage === 'exit' ? ' is-out' : ''}`}><DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} /></div>}
      {finish && result && <LessonSummary key={tries} {...finalSummaryProps({ result, paid, retry, retrying, lessonId })} onClose={onSummaryClose} />}
      {stale && (lessonOn || stage === 'scene') && <button type="button" className="dlgResume" onPointerDown={dialogSound.gesture} data-testid="dialog-resume"><b>Пауза</b><span>Нажми, чтобы продолжить</span></button>}
      {pass && <DialogPassage key={pass} kind={pass} under={under} title={departLabel(dialog)} place={dialog.scene?.place} sign={place.sign} ready={pass !== 'cafe' || voiceReady} onArrive={arrive} onEnd={passEnd} />}
    </div>
  )
}
