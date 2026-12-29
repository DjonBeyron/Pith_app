// Проверка «игра-знакомство собирается» ДО показа приглашения (решения владельца 2026-12-28): не ok — знакомство не предлагается и замка нет (shared/lib/intro/introState.introDecision, ready).
// Грузит данные плана (racePlanSources.loadPlanDeps — кэш 5 минут, без сети пустые источники) и настройку лесенки app_settings.intro_ladder (нет строки / нет прав — null: автоподбор). Никогда не бросает.
// → { ok, why, ladder, source, dropped, plan, deps }: why — 'offline' | 'few' | null. Тот же ответ берёт слой игры (IntroOverlay.jsx) — второй раз ничего не грузится.
import { loadPlanDeps } from '../plan/racePlanSources.js'
import { getAppSetting } from '../../../shared/api/appSettingsApi.js'
import { pLog } from '../../../shared/lib/debug.js'
import { LADDER_KEY } from './introLadder.js'
import { buildIntroGame } from './introPlan.js'

export const WHY_TEXT = { offline: 'Не получилось загрузить слова — проверь сеть', few: 'Игра пока не собирается: мало озвученных слов' }

export async function introReady({ loadDeps = loadPlanDeps, loadSetting = () => getAppSetting(LADDER_KEY), log = pLog } = {}) {
  let deps = {}, setting = null
  try { [deps, setting] = await Promise.all([loadDeps(), Promise.resolve().then(loadSetting).catch(() => null)]) } catch { deps = { errors: ['curricula: ошибка'] } }
  const game = buildIntroGame(deps, setting)
  try {
    log(`[intro] знакомство: ${game.ok ? `лесенка (${game.source === 'setting' ? 'настройка' : 'автоподбор'}) — ${game.ladder.map(w => `${w.text} ${w.level}`).join(', ')}` : `игра не собирается (${game.why})`}${game.dropped.length ? `; пропущено из настройки: ${game.dropped.map(d => `${d.word} — ${d.why}`).join('; ')}` : ''}`)
  } catch { /* журнал не мешает */ }
  return { ...game, deps }
}
