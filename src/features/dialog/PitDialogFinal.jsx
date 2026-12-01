import { useState, useCallback } from 'react'
import DialogScreen from './ui/DialogScreen.jsx'
import { finishDialog } from './ui/dialogFinish.js'
import { ticketLine, noteLine, independenceLine } from './ui/dialogResultText.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import '../../styles/dialog-screen.css'

// Финал модуля = диалог (lessons.script.pitDialog) вместо чат-урока. Открывается из CurriculumView вместо LessonPlayer:
// экран диалога на весь экран → по концу начисления (XP, билет — dialogFinish.js) → итоговая карточка → «Готово» (onSummaryClose: отметки
// прохождения и закрытие, как у чат-плеера). Закрытие крестиком до конца (onClose) ничего не начисляет. Админу — поле «ввести ответ
// текстом» и кнопка лога в GitHub (как в тесте). finalTicket — { moduleId } у финала модуля залогиненного не-Pro, иначе null.
export default function PitDialogFinal({ dialog, lessonId, finalTicket = null, onClose, onSummaryClose }) {
  const { isRealAdmin } = useAdmin()
  const [result, setResult] = useState(null) // { summary, reward } после конца диалога
  const onDone = useCallback(async summary => {
    const reward = await finishDialog({ lessonId, finalTicket, hints: summary.lights.used })
    setResult({ summary, reward })
  }, [lessonId, finalTicket])
  const t = result ? ticketLine(result.reward.ticket, result.summary.lights.used, finalTicket) : null
  const note = result ? noteLine(result.summary.note) : null
  const alone = result ? independenceLine(result.summary.targetHits) : null
  return (
    <div className="dlgFinal">
      <DialogScreen dialog={dialog} allowTyping={isRealAdmin} withLog={isRealAdmin} onDone={onDone} onClose={onClose} />
      {result && (
        <div className="dlgResult" role="dialog" aria-label="Итог финала" data-testid="dialog-result">
          <div className="dlgResultCard">
            <h2 className="dlgResultTitle">Финал пройден</h2>
            {result.reward.awarded > 0 && <p className="dlgResultXp">+{result.reward.awarded} XP</p>}
            {t && <p className={`dlgResultLine dlgResultLine--${t.tone}`}>{t.text}</p>}
            {alone && <p className="dlgResultLine">{alone}</p>}
            {note && <p className="dlgResultLine dlgResultLine--muted">{note}</p>}
            {result.reward.failed && <p className="dlgResultLine dlgResultLine--muted">Начисления не дошли до сервера — проверь связь и пройди финал ещё раз</p>}
            <button type="button" className="dlgResultBtn" onClick={onSummaryClose} data-testid="dialog-result-close">Готово</button>
          </div>
        </div>
      )}
    </div>
  )
}
