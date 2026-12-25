// Сдвиг строк истории выше раскрытого кружка и общие тайминги его анимации — вынесено из useCircleExpand.js (тот перерос 250 строк).
// Одна кривая и длительность на всё: сам кружок (.circleWrap, circle.css — те же 0.24s и кривая) и сдвиг сообщений
// истории выше него. Рассинхрона по таймингу нет по построению
export const CIRCLE_ANIM_MS = 240
export const CIRCLE_ANIM_EASE = 'cubic-bezier(0.4,0,1,1)'
const ROW_TRANSITION = `transform ${CIRCLE_ANIM_MS}ms ${CIRCLE_ANIM_EASE}`

// Сдвиг сообщений истории выше кружка. Анимируем (transition + слой композитора) только те строки, что реально видны
// в рамке плеера ± сдвиг: в длинном чате выше кружка десятки строк, и transform с transition на каждой делал из них
// отдельные слои — на слабом Android это лишние десятки текстур/растеров на каждый тап. Остальные (за экраном) получают то
// же значение мгновенно, без transition: глазом не видно, слоя нет. Чтение прямоугольников — одной пачкой до записей стилей.
// transform: строка значения ('' — вернуть на место).
export function moveHistoryRows(rows, transform, { top, bottom, spread }) {
  const rects = rows.map(el => el.getBoundingClientRect())
  const animated = []
  rows.forEach((el, i) => {
    const r = rects[i]
    const visible = r.bottom > top - spread && r.top < bottom + spread
    if (visible) { el.style.willChange = 'transform'; el.style.transition = ROW_TRANSITION; animated.push(el) }
    else el.style.transition = 'none'
    el.style.transform = transform
  })
  return animated
}
