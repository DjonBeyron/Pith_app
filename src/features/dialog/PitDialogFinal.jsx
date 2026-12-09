import { useState, useCallback, useEffect, useMemo } from 'react'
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
import { lessonPassed, saveLesson, LESSON_TITLE, LESSON_TEXT } from './lesson/lessonStore.js'
import { dialogSound } from './ui/dialogSound.js'
import { unlockSceneAudio } from '../scene/v2/sceneAudioUnlock.js'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01): обычный чат — Пит встречает (видео-кружок), зовёт на «урок с Питом» (lesson/, репетиция без Мии) и присылает карточку
// «Отправиться в Микафе» с заданием → сцена (DialogScreen) → снова чат: Пит разбирает пройденное (огоньки, самостоятельность, замечание, XP, билет) → «Готово» (onSummaryClose: отметки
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
  // «Урок с Питом» (lesson/): в чате две карточки — урок и кафе; кафе закрыто замком, пока урок не пройден (первый заход). Уже проходили / повторный визит — урок можно пропустить или повторить. XP за урок нет.
  const lesson = useMemo(() => lessonOf(given), [given])
  const [passed] = useState(() => lessonPassed(given.id) || (given.visit ?? 1) > 1)
  const [after, setAfter] = useState(null) // чем кончился урок в этом заходе: 'done' | 'quit'
  const [lessonOn, setLessonOn] = useState(null) // идёт урок: { ready } — промис «звук запущен» (жест касания по карточке)
  const startLesson = useCallback(() => { // СИНХРОННО в касании: звук сцен, звук и микрофон игры (как звонок в кафе)
    unlockSceneAudio()
    const srcs = lessonVoiceLines(given).map(l => voice[l.key]?.url).filter(Boolean).map(u => srcOf(u) ?? u).filter(u => String(u).startsWith('blob:'))
    setLessonOn({ ready: dialogSound.begin({ srcs }) })
  }, [given, voice, srcOf])
  const endLesson = useCallback(res => { dialogSound.end(); setLessonOn(null); if (res?.done) { saveLesson(given.id, res.picks); setAfter('done') } else setAfter(a => a ?? 'quit') }, [given.id])
  useEffect(() => () => dialogSound.end(), [])
  const open = !lesson || passed || after === 'done' || isRealAdmin
  const intro = useMemo(() => [
    ...introMessages(dialog),
    ...(lesson ? [...(passed ? [{ id: 'lesson-why', kind: 'text', text: LESSON_TEXT.again }] : []), { id: 'lesson', kind: 'lesson', title: LESSON_TITLE, text: LESSON_TEXT.card }] : []),
    goMessage(dialog), // карточка «Отправиться в Микафе» с заданием: тап по ней ведёт в сцену
    ...(after ? [{ id: `lesson-${after}`, kind: 'text', text: LESSON_TEXT[after] }] : []),
  ], [dialog, lesson, passed, after])
  const cards = { lesson: { ready: !lessonOn }, go: open ? {} : { locked: true, caption: LESSON_TEXT.locked } }
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used, moduleId, visit: given.visit ?? 1, help: targetHelp(summary), words: phraseWords(given) })
    setResult({ summary, log, reward })
  }, [lessonId, finalTicket, onDone, moduleId, given.visit])
  const outro = useMemo(() => (result ? outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }) : []), [result, finalTicket, dialog])
  return (
    <div className="dlgFinal">
      {stage === 'intro' && <DialogChat messages={intro} voice={voice} srcOf={srcOf} title={dialog.title} onGo={() => setStage('scene')} goReady={voiceReady} onLesson={startLesson} cards={cards} onClose={onClose} />}
      {stage === 'intro' && lessonOn && <PitLesson lesson={lesson} voice={voice} srcOf={srcOf} ready={lessonOn.ready} onDone={endLesson} onClose={() => endLesson(null)} />}
      {stage === 'scene' && <DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} />}
      {stage === 'outro' && (result
        ? <DialogChat key="outro" messages={outro} voice={voice} srcOf={srcOf} title={dialog.title} button={{ label: 'Готово', onClick: onSummaryClose }} onClose={onSummaryClose} />
        : <DialogChat key="wait" messages={[{ id: 'w', text: 'Сейчас всё посчитаю…' }]} title={dialog.title} quick />)}
    </div>
  )
}
