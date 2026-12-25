// Кружок слоем поверх ленты (useCircleExpand.js, режим overlay — кружок Пита в чате финала-диалога): расчёт цели полёта, без DOM.
// Раскрытый кружок встаёт в видимой части ленты — между шапкой и нижней панелью, внутри видимого окна (клавиатура), — по центру ширины,
// по высоте как можно ближе к своему месту. История при этом не сдвигается, scrollTop и высота прокрутки ленты не меняются.
const EDGE_GAP = 24 // поля по ширине — как у обычного раскрытия
const OVER_GAP = 12 // слой поверх ленты: отступ от шапки и нижней панели
/** Куда летит кружок-слой: { width, ratio, tx, ty, top, bottom } — в видимой части ленты (feed ∩ рамка плеера ∩ видимое окно), по центру ширины, по высоте — ближайшее к своему месту */
export function overlayTarget({ size, rect, box, feed = null, viewH = Infinity }) {
  const top = Math.max(box.top, feed?.top ?? box.top) + OVER_GAP
  const bottom = Math.min(box.bottom, feed?.bottom ?? box.bottom, viewH) - OVER_GAP
  const width = Math.max(size, Math.min(box.width - EDGE_GAP * 2, bottom - top))
  const cx = rect.left + size / 2, cy = rect.top + size / 2
  const toY = Math.max(top + width / 2, Math.min(bottom - width / 2, cy))
  const r = v => Math.round(v * 100) / 100
  return { width, ratio: width / size, tx: r(box.left + box.width / 2 - cx), ty: r(toY - cy), top, bottom }
}
