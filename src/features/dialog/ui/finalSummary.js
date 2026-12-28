// Что получает экран итога урока (player/LessonSummary.jsx) от финала-диалога: XP, билет, звёзды и предупреждение о недошедших начислениях. Чистая функция.
import { HINT_LIMIT } from '../engine/dialogHints.js'
import { hintsOf } from './useDialogEnd.js'
import { getLocalStars } from '../../../shared/lib/lessonStars.js'

export const WARN_TEXT = 'Начисления не дошли до сервера. Проверь связь'
export const starsLabel = n => (n === 3 ? 'Все три звезды!' : 'Разговор пройден. Остальные звёзды ещё можно собрать')

export function finalSummaryProps({ result, paid, retry, retrying = false, lessonId = null }) {
  const count = lessonId ? result.summary.stars?.count ?? 0 : 0
  return {
    earnedXp: paid?.awarded ?? 0,
    baseXp: result.baseXp,
    ticket: paid?.ticket ? { ...paid.ticket, hints: hintsOf(result.summary) } : null,
    hintLimit: HINT_LIMIT,
    stars: count > 0 ? { earned: count, best: getLocalStars().get(lessonId) ?? 0, label: starsLabel(count) } : null,
    warn: paid?.failed ? { text: WARN_TEXT, onRetry: retry, busy: retrying } : null,
  }
}
