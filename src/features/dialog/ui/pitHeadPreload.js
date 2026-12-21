import pitHead from '../../../shared/assets/pitHead.webp'

// Аватар Пита в сцене (владелец 2026-12-21: «логотип Пита появляется позже остального»): файл (webp, 6,6 КБ) запрашивается, как только загрузился модуль финала, — к входу в кафе он уже в кэше.
// Только запрос: заранее вызванный decode() вместе с decoding="sync" у <img> на iPhone дал пустой круг вместо аватара (журнал владельца, v3.3.568) — картинку показывает обычный <img decoding="async"> в PitTask.
let img = null
export function preloadPitHead() {
  if (img || typeof Image === 'undefined') return
  img = new Image()
  img.src = pitHead
}
preloadPitHead()
