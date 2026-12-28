import { useCallback, useEffect, useRef, useState } from 'react'
import { finishInTime, mergeReward } from './dialogFinish.js'
import { targetHelp, phraseWords } from '../revisit/dialogRevisit.js'
import { ensureProfile } from '../../../shared/api/profileCache.js'
import { getLocalXp } from '../../../shared/lib/localProfile.js'
import { NO_CHECKPOINT } from '../checkpoint/finalCheckpoint.js'

// Конец сцены кафе → начисления и данные для разбора и итога урока. result — { summary, log, reward, baseXp } (reward — как пришёл в первый раз: по нему собран разбор в чате);
// paid — награда для экрана итога (после «Повторить» — обновлённая); retry() — ещё раз finishDialog (на сервере всё идемпотентно).
// Чекпойнт (checkpoint/finalCheckpoint.js): до запроса начислений пишется unpaid — приложение закрыли или сеть пропала, при следующем входе начисления повторяются сразу, без сцены.

/** Подсказки за разговор — ОДИН счёт на всё: звезда 3, карточка-итог, кружок-прощание и билет (engine/dialogStars.hintsUsed) */
export const hintsOf = summary => summary?.stars?.hints ?? summary?.lights?.used ?? 0

const xpBefore = (ms = 3000) => Promise.race([ensureProfile().catch(() => null), new Promise(r => setTimeout(r, ms, null))]).then(p => p?.xp ?? getLocalXp())

export function useDialogEnd({ dialog, lessonId, finalTicket, moduleId, lessonXp = 0, checkpoint = NO_CHECKPOINT }) {
  const [result, setResult] = useState(null)
  const [again, setAgain] = useState(null) // { reward, busy, n } — после «Повторить»
  const args = useRef(null)
  const settle = useCallback(async (unpaid) => { // unpaid = { summary, log, args, baseXp, reward? }
    args.current = unpaid.args
    checkpoint.save({ stage: 'unpaid', unpaid })
    const got = await finishInTime(unpaid.args)
    const reward = unpaid.reward ? mergeReward(unpaid.reward, got) : got
    if (reward.failed) checkpoint.save({ unpaid: { ...unpaid, reward } })
    else checkpoint.clear()
    setResult({ summary: unpaid.summary, log: unpaid.log, reward, baseXp: unpaid.baseXp })
  }, [checkpoint])
  const finish = useCallback(async (summary, log) => {
    const baseXp = await xpBefore() // до начислений: кэш профиля (у гостя — локальный XP)
    await settle({ summary, log, baseXp, args: { lessonId, finalTicket, hints: hintsOf(summary), moduleId, visit: dialog.visit ?? 1, help: targetHelp(summary), words: phraseWords(dialog), stars: summary.stars?.count ?? 0, lessonXp } })
  }, [dialog, lessonId, finalTicket, moduleId, lessonXp, settle])
  const resumed = useRef(false)
  useEffect(() => { if (resumed.current || !checkpoint.entry.unpaid) return; resumed.current = true; settle(checkpoint.entry.unpaid) }, [checkpoint, settle])
  const paid = again?.reward ?? result?.reward ?? null
  const retry = useCallback(async () => {
    if (!args.current) return
    setAgain(a => ({ reward: a?.reward ?? null, busy: true, n: a?.n ?? 0 }))
    const next = await finishInTime({ ...args.current, lessonXp: 0 })
    if (!next.failed) checkpoint.clear()
    setAgain(a => ({ reward: mergeReward(a?.reward ?? result?.reward, next), busy: false, n: (a?.n ?? 0) + 1 }))
  }, [result, checkpoint])
  return { result, finish, paid, retry, retrying: !!again?.busy, tries: again?.n ?? 0 }
}
