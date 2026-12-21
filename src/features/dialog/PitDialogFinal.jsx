import { playSound, preloadSounds, unlockAudio } from '../../shared/lib/sounds.js'
import { useLessonOpenFlag } from '../../shared/lib/lessonOpen.js'
import { pillWin } from './ui/bellSound.js'
import { clog } from './ui/chatLog.js'
import { listWordMemory } from '../../shared/api/memoryApi.js'
import { weakWordsOf } from './lesson/weakWords.js'
import { useState, useCallback, useEffect, useMemo } from 'react'
import { installGameAudioLife } from '../../shared/lib/gameAudioLife.js'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { introMessages, outroMessages, backMessage, goMessage, departLabel } from './ui/dialogChatText.js'
import DialogPassage from './ui/DialogPassage.jsx'
import { buildStats } from './ui/dialogStats.js'
import { loadDialogVoice } from './dialogVoiceStore.js'
import { useVoiceWarm } from './ui/useVoiceWarm.js'
import { targetHelp, phraseWords } from './revisit/dialogRevisit.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import PitLesson from './lesson/PitLesson.jsx'
import { lessonOf, lessonVoiceLines } from './lesson/lessonScript.js'
import { saveLesson, LESSON_TEXT } from './lesson/lessonStore.js'
import { dialogSound } from './ui/dialogSound.js'
import { unlockSceneAudio } from '../scene/v2/sceneAudioUnlock.js'
import LessonSummary from '../player/LessonSummary.jsx'
import { ensureProfile } from '../../shared/api/profileCache.js'
import { getLocalXp } from '../../shared/lib/localProfile.js'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

export const PICK_MS = 700 // пауза между выбором «репетиция / кафе» и переходом: сообщение ученика успевает появиться в чате
const CARDS_OFF = { go: { ready: false } } // после кафе карточка перехода не нажимается; один объект — чат (memo) не перерисовывается на каждый рендер финала

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01, начало — 2026-12-17): обычный чат — кружок Пита (похвала, нужда, задача), вопрос, выбором, пройти репетицию (lesson/, без Мии) или сразу в кафе, и присылает карточку
// репетиции либо «Отправиться в Микафе» с заданием → сцена (DialogScreen) → ТОТ ЖЕ чат: Пит разбирает пройденное (голосовое без текста → «картинка»-итог → кружок); кружок досмотрен — тап по чату открывает
// итог урока, тот же, что у чат-плеера (player/LessonSummary.jsx: полоса XP, «Закрыть»); его «Закрыть» и стрелка в шапке зовут onSummaryClose (отметки прохождения и закрытие, как у чат-плеера) — один раз,
// экран после этого снят. Сам итог ничего не начисляет. Закрытие крестиком до конца (onClose) ничего не начисляет. Начисления (XP, билет — dialogFinish.js) считаются при выходе из сцены.
// Админу — кнопки лога и «что сказать»; onDone(summary, log) — наружу (админский тест). finalTicket — { moduleId } у финала модуля залогиненного не-Pro, иначе null.
export default function PitDialogFinal({ dialog: given, lessonId, finalTicket = null, moduleId = null, onClose, onSummaryClose, onDone = null }) { // moduleId — модуль финала: по нему пишутся визиты (первый — сам финал, повторные — dialog.visit 2 / 3 из «Моей памяти», revisit/)
  const { isRealAdmin } = useAdmin()
  useLessonOpenFlag() // финал — тот же «открытый урок», что чат-плеер: звуки интерфейса после смены аудиосессии сами оживают на ближайшем касании (sounds.js), фон спит, при закрытии микрофон закрывается по-настоящему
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
  const { srcOf } = useVoiceWarm(voice, lessonUrls) // файлы озвучки скачиваются, пока идёт чат перед сценой: реплики играют сразу, без секунды ожидания (журнал v3.3.411)
  const [stage, setStage] = useState('intro') // intro → scene → outro
  const [result, setResult] = useState(null)  // { summary, log, reward, baseXp } после сцены; baseXp — XP до начислений (для полосы итога)
  const [finish, setFinish] = useState(false) // итог урока поверх чата: разбор досмотрен, тап по экрану
  // Репетиция (lesson/) и путь в кафе (владелец 2026-12-17): после кружка и вопроса Пита — выбор панелью внизу. Карточек-ссылок в чате нет: «Порепетировать» — Пит выскакивает поверх чата,
  // чат растворяется, проявляется репетиция; «Сразу в кафе» — на весь экран «Отправляемся в Микафе» с короткой загрузкой, сцена входит лёгким наездом (ui/DialogPassage.jsx).
  // После репетиции Пит пишет, как прошло, и выбор появляется снова. Из развилки репетиции («Сразу в кафе» после первого прохода) — тот же переход в кафе, минуя чат. У финала без репетиции — как раньше, карточка перехода (тап по ней — тот же переход в кафе). XP за репетицию нет.
  const lesson = useMemo(() => lessonOf(given), [given])
  const [weak, setWeak] = useState(undefined) // неокрепшие слова из «Моей памяти» — репетиция выделяет их вторым приоритетом (lesson/weakWords.js); грузятся один раз, пока идёт чат
  useEffect(() => { if (!lesson) return undefined; let live = true; listWordMemory().then(r => { if (live) setWeak(weakWordsOf(r)) }).catch(() => {}); return () => { live = false } }, [lesson])
  const [picks, setPicks] = useState([]) // что выбрано и чем кончились репетиции — сообщениями в ленту
  const [lessonOn, setLessonOn] = useState(null) // идёт репетиция: { ready, shown } — промис «звук запущен» (жест касания по выбору); shown — переход отыграл, репетиция видна
  const [resume, setResume] = useState(null) // с какого шага продолжать репетицию: { step, picks } (PitLesson.onClose)
  const [paused, setPaused] = useState(false) // ушли из репетиции стрелкой: выбор «Продолжить репетицию» / «К Мии в кафе»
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
  const endLesson = useCallback(res => {
    dialogSound.end(res?.done ? '' : 'финал: из репетиции в чат') // в чате микрофон не горит; сразу в кафе — поток остаётся для сцены
    if (!res?.done) { preloadSounds(); unlockAudio(); clog('sound', 'репетиция закрыта касанием — звуки чата пересозданы в этом касании') } // без живого микрофона iPhone не даёт звукам стартовать без касания (журнал чата v3.3.569: после репетиции «не прозвучал»)
    if (res?.done) saveLesson(given.id, res.picks)
    if (res?.done) { setPass('cafe'); return } // репетиция пройдена (одна волна, владелец 2026-12-18): Пит сказал «пошли за пиццей» — сразу переход в кафе; репетиция стоит под переходом, пока он не закроет экран
    setLessonOn(null)
    setResume({ step: res?.step ?? 0, picks: res?.picks ?? {} })
    setPaused(true)
    say('text', LESSON_TEXT.paused)
  }, [given.id, say])
  const pick = useCallback(id => { clog('pick', id); if (id === 'lesson') pillWin(); else playSound('answer-correct', 'финал: выбор пути'); /* репетиция этим же касанием открывает микрофон: файл интерфейса на iPhone запаздывал — играем синтезом */ say('me', id === 'lesson' ? (paused ? LESSON_TEXT.resumeLesson : LESSON_TEXT.pickLesson) : (paused ? LESSON_TEXT.resumeCafe : LESSON_TEXT.pickCafe)); if (id === 'lesson') startLesson(); else leave('cafe') }, [say, startLesson, paused, leave])
  const arrive = useCallback(() => { if (pass === 'cafe') { setStage('scene'); setLessonOn(null) } else setLessonOn(l => (l ? { ...l, shown: true } : l)) }, [pass])
  const passEnd = useCallback(() => setPass(null), [])
  useEffect(() => { installGameAudioLife() }, []) // слежение за уходом в фон — с открытия финала, а не с первого звонка: иначе звонок после возврата из фона доверял «живому» на вид, но немому звуку (журнал владельца 2026-12-10: «нет звука и микрофон не работает»)
  useEffect(() => { dialogSound.end('финал: открыт чат'); return () => dialogSound.end() }, []) // чат открылся с живым потоком прошлой игры — закрываем: в чате значок микрофона не горит (владелец 2026-12-21)
  const head = useMemo(() => ({ start: introMessages(dialog), go: lesson ? [] : [goMessage(dialog)] }), [dialog, lesson]) // отдельно от picks: выбор ученика не пересоздаёт сообщения вступления (кружок Пита получал новую ноду и перерисовывался)
  const intro = useMemo(() => [...head.start, ...picks, ...head.go], [head, picks])
  const choice = useMemo(() => (lesson && !lessonOn && !pass && !leaving ? { options: [{ id: 'lesson', text: paused ? LESSON_TEXT.resumeLesson : LESSON_TEXT.pickLesson }, { id: 'cafe', text: paused ? LESSON_TEXT.resumeCafe : LESSON_TEXT.pickCafe }], onPick: pick } : null), [lesson, lessonOn, pass, pick, paused, leaving])
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const baseXp = (await ensureProfile().catch(() => null))?.xp ?? getLocalXp() // до начислений: кэш профиля (у гостя — локальный XP)
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used, moduleId, visit: given.visit ?? 1, help: targetHelp(summary), words: phraseWords(given) })
    setResult({ summary, log, reward, baseXp })
  }, [lessonId, finalTicket, onDone, moduleId, given.visit])
  // Голосовое «вернулись» от итога не зависит — идёт сразу по возвращении в чат, пока сервер считает начисления (раньше чат ждал итог с точками «печатает», потом точки гасли и шли второй раз);
  // объект один на весь разбор: приход итога не пересоздаёт уже играющее голосовое. Остальное (сводка, кружок) дописывается, когда итог готов.
  const back = useMemo(() => backMessage(dialog), [dialog])
  const outro = useMemo(() => (stage !== 'outro' ? [] : !result ? [back] : [back, ...outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }).slice(1)]), [stage, back, result, finalTicket, dialog])
  // Чат ОДИН на весь финал (владелец 2026-12-10: «вернуться в тот же чат, та же история»): на время сцены он спрятан, после кафе в ту же ленту дописывается разбор
  // (голосовое → «картинка»-итог → кружок). Кнопки «Готово» нет: после кружка — тап по экрану и итог урока; стрелка в шапке выходит сразу (она же ставит отметки прохождения, onSummaryClose).
  const before = stage === 'intro'
  const openFinish = useCallback(() => { dialogSound.end('финал: итог урока'); preloadSounds(); unlockAudio(); setFinish(true) }, []) // касание: микрофон закрыт, звуки итога пересозданы
  const messages = useMemo(() => [...intro, ...outro], [intro, outro])
  const goCafe = useCallback(() => setPass('cafe'), [])
  return (
    <div className="dlgFinal">
      <div style={{ display: stage === 'scene' ? 'none' : 'contents' }}>
        <DialogChat admin={isRealAdmin} dialogId={dialog.id ?? ''} messages={messages} voice={voice} srcOf={srcOf} title={dialog.title} onGo={goCafe} goReady={voiceReady && !pass} cards={before ? null : CARDS_OFF}
          choice={before ? choice : null} waiting={stage === 'outro' && !result} onFinishTap={result && !finish ? openFinish : null} onClose={before ? onClose : onSummaryClose} />
      </div>
      {before && lessonOn && <div className={`dlgLessonWrap${lessonOn.shown ? '' : ' is-hidden'}`}><PitLesson lesson={lesson} weakWords={weak} resume={resume} voice={voice} srcOf={srcOf} ready={lessonOn.ready} admin={isRealAdmin} dialogId={dialog.id ?? ''} onDone={endLesson} onClose={endLesson} /></div>}
      {stage === 'scene' && <div className="dlgSceneIn"><DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} /></div>}
      {finish && result && <LessonSummary earnedXp={result.reward?.awarded ?? 0} baseXp={result.baseXp} onClose={onSummaryClose} />}
      {stale && (lessonOn || stage === 'scene') && <button type="button" className="dlgResume" onPointerDown={dialogSound.gesture} data-testid="dialog-resume"><b>Пауза</b><span>Нажми, чтобы продолжить</span></button>}
      {pass && <DialogPassage key={pass} kind={pass} title={departLabel(dialog)} ready={pass !== 'cafe' || voiceReady} onArrive={arrive} onEnd={passEnd} />}
    </div>
  )
}
