import PitDialogFinal from '../dialog/PitDialogFinalLazy.jsx'
import { finalRewards } from './finalModule.js'

// Урок с финалом-диалогом (script.pitDialog) — один плеер для всех входов: схема модуля (CurriculumView) и урок по прямой ссылке (StandaloneLessonRunner). module — { id, lessonIds, isPro } | null.
export default function PitFinalPlayer({ playerData, lessonId, user, module = null, onClose, onSummaryClose }) {
  return <PitDialogFinal dialog={playerData.pitDialog} lessonId={lessonId} {...finalRewards({ lessonId, user, module })} lessonXp={playerData.lessonXp ?? 0} onClose={onClose} onSummaryClose={onSummaryClose} />
}
