import { setTtsBorrow } from './ttsBorrow.js'
import { getElevenLabsQuota } from './ttsApi.js'

// «Занять кредиты» для озвучки слов голосом Пита (лесенка первой игры, посты): у аккаунта Пита кончились кредиты ElevenLabs —
// спрашиваем, занять ли у аккаунта Мии, и повторяем только упавшее. Голос остаётся Пита, платит ключ Мии; заём действует только
// на этот повтор. Тот же вопрос, что в озвучке финала (admin/speech/DialogVoiceBlock.jsx, решение владельца 2026-12-20: «просто попап»).
const OUT = /закончились кредиты/
const NAME = { mia: 'Мии', pit: 'Пита' }

/** Какие из упавших ({ id: текст ошибки }) упали из-за кредитов */
export const outOfCredits = failed => Object.keys(failed ?? {}).filter(id => OUT.test(failed[id]))

/**
 * failed — { id: текст ошибки } после прогона; retry(ids) → Promise<{ id: текст }> — повторить эти и вернуть, что упало снова.
 * own — чей голос ('pit' | 'mia'). → новый failed (без занятого и озвученного). Вопроса нет, если кредиты ни при чём или у другого аккаунта их тоже нет.
 */
export async function retryOnBorrow(failed, retry, { own = 'pit', ask = text => window.confirm(text), quota = getElevenLabsQuota, borrow = setTtsBorrow } = {}) {
  const ids = outOfCredits(failed)
  if (!ids.length) return failed
  const from = own === 'mia' ? 'pit' : 'mia'
  const q = await Promise.resolve().then(() => quota(from === 'mia' ? 'mia' : null)).catch(() => null)
  const rest = q ? Math.max(0, q.limit - q.used) : null
  if (rest === 0) return failed
  if (!ask(`У аккаунта ElevenLabs ${NAME[own]} закончились кредиты. Занять у аккаунта ${NAME[from]}${rest != null ? ` (осталось ${rest})` : ''}? Озвучится голосом ${NAME[own]}.`)) return failed
  const rest0 = Object.fromEntries(Object.entries(failed).filter(([id]) => !ids.includes(id)))
  borrow(own)
  try { return { ...rest0, ...(await retry(ids)) } } finally { borrow('') }
}
