import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { introMessages, outroMessages, goMessage } from './ui/dialogChatText.js'
import { buildStats } from './ui/dialogStats.js'
import { loadDialogVoice } from './dialogVoiceStore.js'
import { useVoiceWarm } from './ui/useVoiceWarm.js'
import { targetHelp, phraseWords } from './revisit/dialogRevisit.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import DialogDrillHost from './drill/DialogDrillHost.jsx'
import { drillOf, drillPlan, drillItems, readDrill, saveDrill, DRILL_TITLE, DRILL_TEXT } from './drill/dialogDrill.js'
import { takeRaceResult } from '../pitrace/raceLastResult.js'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01): обычный чат — Пит встречает (видео-кружок) и присылает карточку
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
  // «Репетиция заказа» (drill/): в чате две карточки — репетиция и кафе; кафе закрыто замком, пока репетиция не пройдена (первый заход). Уже проходили / повторный визит — репетицию можно пропустить или повторить.
  const drill = useMemo(() => drillOf(given), [given])
  const plan = useMemo(() => drillPlan(given), [given])
  const [passed] = useState(() => readDrill(given.id).done || (given.visit ?? 1) > 1)
  const [after, setAfter] = useState(null) // чем кончилась репетиция в этом заходе: 'done' | 'quit'
  const [game, setGame] = useState({ phase: 'wait', busy: false, ready: false, problem: '' })
  const startRef = useRef(null)
  // игра закрылась: дошла до итога (директор гонки оставил результат) — репетиция пройдена; бросили раньше — нет
  const drillDone = useCallback(() => { const r = takeRaceResult(); if (r?.res) { saveDrill(given.id, drillItems(given, r.res)); setAfter('done') } else setAfter(a => a ?? 'quit') }, [given])
  const open = !drill || passed || after === 'done' || isRealAdmin || !!game.problem // сбой игры (нет микрофона, нет модели слуха) кафе не запирает
  const intro = useMemo(() => [
    ...introMessages(dialog),
    ...(drill ? [...(passed || drill.intro ? [{ id: 'drill-why', kind: 'text', text: passed ? DRILL_TEXT.again : drill.intro }] : []), { id: 'drill', kind: 'drill', title: DRILL_TITLE, text: DRILL_TEXT.card }] : []),
    goMessage(dialog), // карточка «Отправиться в Микафе» с заданием: тап по ней ведёт в сцену
    ...(after ? [{ id: `drill-${after}`, kind: 'text', text: DRILL_TEXT[after] }] : []),
  ], [dialog, drill, passed, after])
  const cards = { drill: { ready: game.phase === 'wait' && !game.busy && game.ready, caption: game.problem || (game.phase !== 'wait' ? 'Игра идёт' : !game.ready ? (game.voskText || 'Готовлю игру…') : '') }, go: open ? {} : { locked: true, caption: DRILL_TEXT.locked } }
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used, moduleId, visit: given.visit ?? 1, help: targetHelp(summary), words: phraseWords(given) })
    setResult({ summary, log, reward })
  }, [lessonId, finalTicket, onDone, moduleId, given.visit])
  const outro = useMemo(() => (result ? outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }) : []), [result, finalTicket, dialog])
  return (
    <div className="dlgFinal">
      {stage === 'intro' && <DialogChat messages={intro} voice={voice} srcOf={srcOf} title={dialog.title} onGo={() => setStage('scene')} goReady={voiceReady} onDrill={() => { takeRaceResult(); startRef.current?.() }} cards={cards} onClose={onClose} />}
      {stage === 'intro' && plan && <DialogDrillHost plan={plan} startRef={startRef} onStatus={setGame} onDone={drillDone} admin={isRealAdmin} />}
      {stage === 'scene' && <DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} />}
      {stage === 'outro' && (result
        ? <DialogChat key="outro" messages={outro} voice={voice} srcOf={srcOf} title={dialog.title} button={{ label: 'Готово', onClick: onSummaryClose }} onClose={onSummaryClose} />
        : <DialogChat key="wait" messages={[{ id: 'w', text: 'Сейчас всё посчитаю…' }]} title={dialog.title} quick />)}
    </div>
  )
}
