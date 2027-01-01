// Где стоят Пит-проводник, его облачко и подсветка — чистый расчёт по одному замеру цели на шаг (без DOM).
// Пит встаёт вплотную к цели (под ней или над ней — где больше места), облачко — за Питом, дальше от цели: цель не перекрыта.
// Высоту облачка не меряем: снизу от цели оно привязано верхом (top), сверху — низом (bottom), и растёт от Пита прочь.
export const PIT_W = 112, PIT_H = 121 // коробка Пита на обычном экране (голова + дымка)
export const PIT_SMALL = 0.76        // на узком или низком экране
export const GAP = 6, EDGE = 8, BUBBLE_EDGE = 12, BUBBLE_MAX = 400
export const BUBBLE_NEED = 196       // столько места облачку хватает на самую длинную реплику на 320 px (с кнопками; замер — 176)

const clamp = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b))
export const pitScale = (vw, vh) => (vw < 360 || vh < 640 ? PIT_SMALL : 1)

/**
 * vw, vh — экран; top, bottom — занятое сверху (вырез) и снизу (нижняя панель: облачко на неё не заходит, если цель не на ней);
 * rect — цель { left, top, width, height } или null.
 * → { side: 'below' | 'above' | 'center', pit: { x, y, k }, bubble: { left, right, top | bottom }, tailX, ring: { x, y, w, h } | null }
 */
export function guidePlace({ vw, vh, top = 0, bottom = 0, rect = null }) {
  const k = pitScale(vw, vh), pw = PIT_W * k, ph = PIT_H * k
  const bl = Math.max(BUBBLE_EDGE, (vw - BUBBLE_MAX) / 2)
  const bubbleX = { left: bl, right: bl }
  const tail = x => clamp(x + pw / 2 - bl, 26, vw - 2 * bl - 26)
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
    const x = (vw - pw) / 2, y = Math.max(top + 70, vh * 0.2)
    return { side: 'center', pit: { x, y, k }, bubble: { ...bubbleX, top: y + ph - 4 }, tailX: tail(x), ring: null }
  }
  const lo = top + EDGE, hi = vh - EDGE
  const ring = { x: rect.left - 6, y: rect.top - 6, w: rect.width + 12, h: rect.height + 12 }
  const onBar = rect.top >= vh - bottom - 1 // цель на нижней панели
  const floor = onBar ? hi : vh - bottom - EDGE
  const below = floor - (ring.y + ring.h), above = ring.y - lo
  const x = clamp(rect.left + rect.width / 2 - pw / 2, EDGE, vw - pw - EDGE)
  if (!onBar && below >= above) {
    // Места под целью не хватает — Пит с облачком поднимаются, но не выше, чем нужно (цель прикрыта снизу как можно меньше)
    const y = Math.min(ring.y + ring.h + GAP, Math.max(lo, floor - BUBBLE_NEED - ph))
    return { side: 'below', pit: { x, y, k }, bubble: { ...bubbleX, top: y + ph - 4 }, tailX: tail(x), ring }
  }
  const y = Math.max(ring.y - GAP - ph, Math.min(lo + BUBBLE_NEED, hi - ph))
  return { side: 'above', pit: { x, y, k }, bubble: { ...bubbleX, bottom: vh - y - 4 }, tailX: tail(x), ring }
}

/** Сколько высоты остаётся цели между шапкой вкладки (head) и нижней панелью, если рядом встают Пит и облачко */
export const targetRoom = ({ vh, head = 0, bottom = 0, k = 1 }) => vh - bottom - EDGE - head - 10 - (BUBBLE_NEED + PIT_H * k + GAP + 12)

/** Из мест-кандидатов (замеры по убыванию размера, null — элемента нет) — первое, что помещается; не помещается ни одно — самое маленькое */
export function pickTarget(rects, room) {
  const have = rects.filter(Boolean)
  return have.find(r => r.height <= room) ?? have.at(-1) ?? null
}

/**
 * На сколько прокрутить вкладку перед замером, чтобы цель встала под шапкой (head — её нижний край), а под целью хватило места Питу с облачком.
 * Цель целиком на экране и места хватает — 0. max — сколько ещё можно прокрутить вниз, cur — текущая прокрутка.
 */
export function guideScroll({ rect, vh, head = 0, bottom = 0, cur = 0, max = 0, k = 1 }) {
  if (!rect) return 0
  const need = BUBBLE_NEED + PIT_H * k + GAP + 12
  const floor = vh - bottom - EDGE
  const fits = rect.top >= head && rect.top + rect.height <= floor
  if (fits && Math.max(floor - rect.top - rect.height, rect.top - head) >= need) return 0
  return clamp(rect.top - head - 10, -cur, max - cur)
}
