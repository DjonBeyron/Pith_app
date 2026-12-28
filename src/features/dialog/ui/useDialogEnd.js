import { useCallback, useRef, useState } from 'react'
import { finishInTime, mergeReward } from './dialogFinish.js'
import { targetHelp, phraseWords } from '../revisit/dialogRevisit.js'
import { ensureProfile } from '../../../shared/api/profileCache.js'
import { getLocalXp } from '../../../shared/lib/localProfile.js'

// Конец сцены кафе → начисления и данные для разбора и итога урока. result — { summary, log, reward, baseXp } (reward — как пришёл в первый раз: по нему собран разбор в чате);
// paid — награда для экрана итога (после «Повторить» — обновлённая); retry() — ещё раз finishDialog (на сервере всё идемпотентно).

/** Подсказки за разговор — ОДИН счёт на всё: звезда 3, карточка-итог, кружок-прощание и билет (engine/dialogStars.hintsUsed) */
export const hintsOf = summary => summary?.stars?.hints ?? summary?.lights?.used ?? 0

const xpBefore = (ms = 3000) => Promise.race([ensureProfile().catch(() => null), new Promise(r => setTimeout(r, ms, null))]).then(p => p?.xp ?? getLocalXp())

export function useDialogEnd({ dialog, lessonId, finalTicket, moduleId, lessonXp = 0 }) {
  const [result, setResult] = useState(null)
  const [again, setAgain] = useState(null) // { reward, busy, n } — после «Повторить»
  const args = useRef(null)
  const finish = useCallback(async (summary, log) => {
    const baseXp = await xpBefore() // до начислений: кэш профиля (у гостя — локальный XP)
    args.current = { lessonId, finalTicket, hints: hintsOf(summary), moduleId, visit: dialog.visit ?? 1, help: targetHelp(summary), words: phraseWords(dialog), stars: summary.stars?.count ?? 0, lessonXp }
    const reward = await finishInTime(args.current)
    setResult({ summary, log, reward, baseXp })
  }, [dialog, lessonId, finalTicket, moduleId, lessonXp])
  const paid = again?.reward ?? result?.reward ?? null
  const retry = useCallback(async () => {
    if (!args.current) return
    setAgain(a => ({ reward: a?.reward ?? null, busy: true, n: a?.n ?? 0 }))
    const next = await finishInTime({ ...args.current, lessonXp: 0 })
    setAgain(a => ({ reward: mergeReward(a?.reward ?? result?.reward, next), busy: false, n: (a?.n ?? 0) + 1 }))
  }, [result])
  return { result, finish, paid, retry, retrying: !!again?.busy, tries: again?.n ?? 0 }
}
