import { useState, useCallback, useEffect, useMemo } from 'react'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import DialogRehearse from './ui/DialogRehearse.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { introMessages, outroMessages, goLabel, cheatMessage, rehearseAsk, rehearseReply } from './ui/dialogChatText.js'
import { buildStats } from './ui/dialogStats.js'
import { loadDialogVoice } from './dialogVoiceStore.js'
import { useVoiceWarm } from './ui/useVoiceWarm.js'
import { targetHelp, phraseWords } from './revisit/dialogRevisit.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01): обычный чат — Пит встречает, объясняет правила (картинка-схема) и даёт кнопку
// «Отправиться в кафе» → сцена (DialogScreen) → снова чат: Пит разбирает пройденное (огоньки, самостоятельность, замечание, XP, билет) → «Готово» (onSummaryClose: отметки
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
  // Репетиция целевой фразы перед первым визитом: одна попытка вслух в чате, без Мии (DialogRehearse); при любом исходе Пит отвечает и открывает кнопку «в кафе»
  const phrase = (given.visit ?? 1) === 1 ? dialog.target?.phrase : null
  const [rehearsed, setRehearsed] = useState(null)
  const intro = useMemo(() => [...introMessages(dialog), ...(phrase && cheatMessage(dialog) ? [cheatMessage(dialog)] : []), ...(phrase ? [rehearseAsk(phrase)] : []), ...(phrase && rehearsed ? [rehearseReply(rehearsed)] : [])], [dialog, phrase, rehearsed])
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used, moduleId, visit: given.visit ?? 1, help: targetHelp(summary), words: phraseWords(given) })
    setResult({ summary, log, reward })
  }, [lessonId, finalTicket, onDone, moduleId, given.visit])
  const outro = useMemo(() => (result ? outroMessages({ stats: buildStats(result.log, result.summary, dialog), summary: result.summary, reward: result.reward, finalTicket, dialog }) : []), [result, finalTicket, dialog])
  return (
    <div className="dlgFinal">
      {stage === 'intro' && <DialogChat messages={intro} voice={voice} srcOf={srcOf} title={dialog.title} button={{ label: goLabel(dialog), onClick: () => setStage('scene'), disabled: !voiceReady }}
        panel={phrase && !rehearsed ? <DialogRehearse phrase={phrase} onDone={setRehearsed} /> : null} onClose={onClose} />}
      {stage === 'scene' && <DialogScreen dialog={dialog} admin={isRealAdmin} srcOf={srcOf} onDone={sceneDone} onClose={onClose} />}
      {stage === 'outro' && (result
        ? <DialogChat key="outro" messages={outro} voice={voice} srcOf={srcOf} title={dialog.title} button={{ label: 'Готово', onClick: onSummaryClose }} onClose={onSummaryClose} />
        : <DialogChat key="wait" messages={[{ id: 'w', text: 'Сейчас всё посчитаю…' }]} title={dialog.title} quick />)}
    </div>
  )
}
