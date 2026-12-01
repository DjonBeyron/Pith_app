import { useState, useCallback, useMemo } from 'react'
import DialogScreen from './ui/DialogScreen.jsx'
import DialogChat from './ui/DialogChat.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { introMessages, outroMessages, goLabel } from './ui/dialogChatText.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import '../../styles/dialog-screen.css'
import '../../styles/dialog-chat.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Цепочка (владелец 2026-12-01): обычный чат — Пит встречает, объясняет правила (картинка-схема) и даёт кнопку
// «Отправиться в кафе» → сцена (DialogScreen) → снова чат: Пит разбирает пройденное (огоньки, самостоятельность, замечание, XP, билет) → «Готово» (onSummaryClose: отметки
// прохождения и закрытие, как у чат-плеера). Закрытие крестиком до конца (onClose) ничего не начисляет. Начисления (XP, билет — dialogFinish.js) считаются при выходе из сцены.
// Админу — ввод текстом и кнопка лога; onDone(summary, log) — наружу (админский тест). finalTicket — { moduleId } у финала модуля залогиненного не-Pro, иначе null.
export default function PitDialogFinal({ dialog, lessonId, finalTicket = null, onClose, onSummaryClose, onDone = null }) {
  const { isRealAdmin } = useAdmin()
  const [stage, setStage] = useState('intro') // intro → scene → outro
  const [result, setResult] = useState(null)  // { summary, reward } после сцены
  const intro = useMemo(() => introMessages(dialog), [dialog])
  const sceneDone = useCallback(async (summary, log) => {
    onDone?.(summary, log)
    setStage('outro')
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used })
    setResult({ summary, reward })
  }, [lessonId, finalTicket, onDone])
  const outro = useMemo(() => (result ? outroMessages({ ...result, finalTicket }) : []), [result, finalTicket])
  return (
    <div className="dlgFinal">
      {stage === 'intro' && <DialogChat messages={intro} button={{ label: goLabel(dialog), onClick: () => setStage('scene') }} onClose={onClose} />}
      {stage === 'scene' && <DialogScreen dialog={dialog} allowTyping={isRealAdmin} withLog={isRealAdmin} onDone={sceneDone} onClose={onClose} />}
      {stage === 'outro' && (result
        ? <DialogChat key="outro" messages={outro} button={{ label: 'Готово', onClick: onSummaryClose }} />
        : <DialogChat key="wait" messages={[{ id: 'w', text: 'Сейчас всё посчитаю…' }]} quick />)}
    </div>
  )
}
