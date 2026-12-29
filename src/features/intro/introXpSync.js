import { readIntro, writeIntro, patchResult } from '../../shared/lib/intro/introState.js'
import { xpPending, seenXp, notifyIntroXp } from '../../shared/lib/intro/introXp.js'
import { saveIntro } from '../../shared/api/introApi.js'
import { claimIntroXp } from '../../shared/api/introXpApi.js'
import { refreshProfile } from '../../shared/api/profileCache.js'
import { trackIntro } from './introEvents.js'

// Начислить XP за игру-знакомство (shared/lib/intro/introXp.js — что и когда; сервер — claim_intro_xp). Зовёт хук знакомства при
// каждом изменении состояния: сразу после игры, при открытии приложения с неначисленным итогом, после входа гостя.
// Дважды не начислит: сервер начисляет один раз на профиль, а здесь отметка result.xpGot не даёт даже спрашивать повторно.
// Не вышло (нет сети, сервер без миграции) — ничего не пишем и не обещаем; на этого человека в этой сессии больше не пробуем.
const tried = new Set() // кого в этой сессии уже спрашивали без успеха
let busy = false
const WAIT_MS = 3000

/** → Promise<состояние | null> (null — ничего не менялось) */
export async function syncIntroXp(uid = null, { deps = {} } = {}) {
  const claim = deps.claim ?? claimIntroXp, save = deps.save ?? saveIntro, refresh = deps.refresh ?? refreshProfile
  if (busy || !xpPending(readIntro(), uid) || tried.has(uid)) return null
  busy = true
  try {
    let res = await claim(seenXp())
    // сервер ещё не знает, что игра сыграна (запись итога в пути) — спросим ещё раз чуть позже; снова рано — при следующем изменении состояния
    if (res?.wait) { await new Promise(r => setTimeout(r, deps.waitMs ?? WAIT_MS)); res = xpPending(readIntro(), uid) ? await claim(seenXp()) : null; if (!res || res.wait) return null }
    if (!res) { tried.add(uid); return null }
    if (!xpPending(readIntro(), uid)) return null // пока ждали ответа, состояние сменилось (выход из аккаунта)
    const next = writeIntro(patchResult(readIntro(), { xpGot: res.xp }))
    notifyIntroXp(res.xp)
    if (!res.repeat) { trackIntro('xp', { xp: res.xp }); Promise.resolve().then(refresh).catch(() => {}) } // свежий XP — вкладке «Профиль»
    return save(next)
  } finally { busy = false }
}

/** Только для тестов */
export const resetIntroXpSync = () => { tried.clear(); busy = false }
