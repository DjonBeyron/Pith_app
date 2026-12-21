import pitHead from '../../../shared/assets/pitHead.webp'

// Аватар Пита в сцене (владелец 2026-12-21: «при заходе в кафе логотип Пита появляется позже остального»). Причина: картинка (webp, 6,6 КБ) начинала грузиться и декодироваться только
// когда сцена уже на экране (<img decoding="async"> в PitTask) — кружок и зелёная точка рисовались сразу, голова догружалась после. Теперь файл запрашивается и декодируется,
// как только загрузился модуль сцены (preloadPitHead зовётся при импорте), а <img> в PitTask — decoding="sync", fetchpriority="high": с первым кадром сцены голова на месте.
// preloadPitHead можно позвать и раньше — из чата перед кафе (PitDialogFinal) или из ленивой обёртки PitDialogFinalLazy: тогда картинка уже в кэше к входу.
let img = null
export function preloadPitHead() {
  if (img || typeof Image === 'undefined') return
  img = new Image()
  img.decoding = 'async'
  img.src = pitHead
  img.decode?.().catch(() => {}) // декодирование заранее; не вышло — браузер декодирует при показе
}
preloadPitHead()
export default pitHead
