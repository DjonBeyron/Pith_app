// Три звезды сцены (вместо «жизней»-огоньков): загораются за то, что ученик смог САМ, а не гаснут за помощь. 1 — Мия поняла первый ответ; 2 — целевая фраза прозвучала без готового образца
// Пита; 3 — перенос фразы в новую ситуацию без образца (в диалоге без переноса — сцена пройдена до конца). Варианты ответа после заминки и перевод звезду не отнимают — только образец целиком (ступень 3).
// Счёт подсказок для сервера («Чистый финал») остаётся прежним — dialogHints.lightsInfo. Чистая функция.
import { MAX_LEVEL } from './dialogHints.js'

export const STAR_COUNT = 3

export function starsInfo(state, dialog) {
  const own = role => (state.targetHits ?? []).some(h => h.role === role && h.help < MAX_LEVEL)
  const hasTransfer = (dialog?.turns ?? []).some(t => (t.intents ?? []).some(i => i.transfer))
  const list = [(state.log ?? []).some(l => l.kind === 'intent'), own('target'), hasTransfer ? own('transfer') : !!state.done]
  return { list, count: list.filter(Boolean).length, total: STAR_COUNT }
}
