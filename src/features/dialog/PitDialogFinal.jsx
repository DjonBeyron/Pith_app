import { useState, useCallback, useEffect, useMemo } from 'react'
import { installGameAudioLife } from '../../shared/lib/gameAudioLife.js'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { introMessages, outroMessages, goMessage } from './ui/dialogChatText.js'
import { buildStats } from './ui/dialogStats.js'
import { loadDialogVoice } from './dialogVoiceStore.js'
import { useVoiceWarm } from './ui/useVoiceWarm.js'
import { targetHelp, phraseWords } from './revisit/dialogRevisit.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import PitLesson from './lesson/PitLesson.jsx'
import { lessonOf, lessonVoiceLines } from './lesson/lessonScript.js'
import { saveLesson, LESSON_TITLE, LESSON_TEXT, PASS_PART } from './lesson/lessonStore.js'
import { dialogSound } from './ui/dialogSound.js'
import { unlockSceneAudio } from '../scene/v2/sceneAudioUnlock.js'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01): обычный чат — Пит встречает (видео-кружок), спрашивает выбором, пройти репетицию (lesson/, без Мии) или сразу в кафе, и присылает карточку
// репетиции либо «Отправиться в Микафе» с заданием → сцена (DialogScreen) → ТОТ ЖЕ чат: Пит разбирает пройденное (голосовое, «картинка»-итог, замечание, кружок); выход стрелкой в шапке (onSummaryClose: отметки
// прохождения и закрытие, как у чат-плеера). Закрытие крестиком до конца (onClose) ничего не начисляет. Начисления (XP, билет — dialogFinish.js) считаются при выходе из сцены.
// Админу — кнопки лога и «что сказать»; onDone(summary, log) — наружу (админский тест). finalTicket — { moduleId } у финала модуля залогиненного не-Pro, иначе null.
export default function PitDialogFinal({ dialog: given, lessonId, finalTicket = null, moduleId = null, onClose, onSummaryClose, onDone = null }) { // moduleId — модуль финала: по нему пишутся визиты (первый — сам финал, повторные — dialog.visit 2 / 3 из «Моей памяти», revisit/)
  const { isRealAdmin } = useAdmin()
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
  const { srcOf } = useVoiceWarm(voice) // файлы озвучки скачиваются, пока идёт чат перед сценой: реплики играют сразу, без секунды ожидания (журнал v3.3.411)
  const [stage, setStage] = useState('intro') // intro → scene → outro
  const [result, setResult] = useState(null)  // { summary, log, reward } после сцены
  // Репетиция (lesson/): после кружка Пита — выбор; «репетиция» — в чате её карточка, ссылка на кафе появляется, когда репетиция закончена или пройдена на PASS_PART и закрыта; «кафе» — сразу ссылка. XP нет.
  const lesson = useMemo(() => lessonOf(given), [given])
  const [path, setPath] = useState(lesson ? null : 'cafe') // null — ещё выбирает | 'lesson' | 'cafe'
  const [after, setAfter] = useState(null) // чем кончилась репетиция в этом заходе: 'done' | 'enough' | 'quit'
  const [lessonOn, setLessonOn] = useState(null) // идёт репетиция: { ready } — промис «звук запущен» (жест касания по карточке)
  const startLesson = useCallback(() => { // СИНХРОННО в касании: звук сцен, звук и микрофон игры (как звонок в кафе)
    unlockSceneAudio()
    const srcs = lessonVoiceLines(given).map(l => voice[l.key]?.url).filter(Boolean).map(u => srcOf(u) ?? u).filter(u => String(u).startsWith('blob:'))
    setLessonOn({ ready: dialogSound.begin({ srcs }) })
  }, [given, voice, srcOf])
  const endLesson = useCallback(res => {
    dialogSound.end(); setLessonOn(null)
    if (res?.done) { saveLesson(given.id, res.picks); setAfter('done') } else setAfter(a => (a === 'done' || a === 'enough' ? a : (res?.part ?? 0) >= PASS_PART ? 'enough' : 'quit'))
  }, [given.id])
  useEffect(() => { installGameAudioLife() }, []) // слежение за уходом в фон — с открытия финала, а не с первого звонка: иначе звонок после возврата из фона доверял «живому» на вид, но немому звуку (журнал владельца 2026-12-10: «нет звука и микрофон не работает»)
  useEffect(() => () => dialogSound.end(), [])
  const open = path === 'cafe' || after === 'done' || after === 'enough'
  const intro = useMemo(() => [
    ...introMessages(dialog),
    ...(lesson && path ? [{ id: 'me', kind: 'me', text: path === 'lesson' ? LESSON_TEXT.pickLesson : LESSON_TEXT.pickCafe }] : []),
    ...(path === 'lesson' ? [{ id: 'lesson', kind: 'lesson', title: LESSON_TITLE, text: LESSON_TEXT.card }] : []),
    ...(after ? [{ id: `lesson-${after}`, kind: 'text', text: LESSON_TEXT[after] }] : []),
    ...(open ? [goMessage(dialog)] : []), // карточка «Отправиться в Микафе» с заданием: тап по ней ведёт в сцену
  ], [dialog, lesson, path, after, open])
  const cards = { lesson: { ready: !lessonOn } }
  const choice = useMemo(() => (lesson && !path ? { options: [{ id: 'lesson', text: LESSON_TEXT.pickLesson }, { id: 'cafe', text: LESSON_TEXT.pickCafe }], onPick: setPath } : null), [lesson, path])
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used, moduleId, visit: given.visit ?? 1, help: targetHelp(summary), words: phraseWords(given) })
    setResult({ summary, log, reward })
  }, [lessonId, finalTicket, onDone, moduleId, given.visit])
  const outro = useMemo(() => (result ? outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }) : []), [result, finalTicket, dialog])
  // Чат ОДИН на весь финал (владелец 2026-12-10: «вернуться в тот же чат, та же история»): на время сцены он спрятан, после кафе в ту же ленту дописывается разбор
  // (голосовое → «картинка»-итог → замечание → кружок). Кнопки «Готово» нет: выход — стрелкой в шапке (после кафе она же ставит отметки прохождения, onSummaryClose).
  const before = stage === 'intro'
  const messages = useMemo(() => [...intro, ...outro], [intro, outro])
  const off = { ready: false }
  return (
    <div className="dlgFinal">
      <div style={{ display: stage === 'scene' ? 'none' : 'contents' }}>
        <DialogChat messages={messages} voice={voice} srcOf={srcOf} title={dialog.title} onGo={() => setStage('scene')} goReady={voiceReady} onLesson={startLesson} cards={before ? cards : { lesson: off, go: off }}
          choice={before ? choice : null} waiting={stage === 'outro' && !result} onClose={before ? onClose : onSummaryClose} />
      </div>
      {before && lessonOn && <PitLesson lesson={lesson} voice={voice} srcOf={srcOf} ready={lessonOn.ready} admin={isRealAdmin} dialogId={dialog.id ?? ''} onDone={endLesson} onClose={endLesson} />}
      {stage === 'scene' && <DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} />}
    </div>
  )
}
