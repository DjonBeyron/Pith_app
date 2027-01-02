// «Пилюля лопнула» — ответ «не знаю» в игре-знакомстве (plan.intro, pitrace/intro/introPass.js; владелец, журнал v3.3.621: «если я говорю
// "не знаю", пилюля должна лопнуть»). Не «верно» (улёт вверх) и не «ошибка» (красная дрожь): пузырь надулся и лопнул — без красного и тряски.
//  • сама пилюля: одна WAAPI-анимация на композиторе — стоит на месте, scale 1 → 1,22 → 1,34 и гаснет (≈ 340 мс), потом возвращается в пул;
//  • залп: кольцо по форме пилюли и POP_PARTS капель её цвета расходятся от краёв — отдельный узел поверх игры (position: fixed по рамке
//    пилюли, прочитанной один раз ДО записей), только transform и opacity, после анимации узел снимается. Узлов на залп: 2 + POP_PARTS;
//  • слабое устройство и «меньше движения» (calmPop): пилюля просто гаснет за POP_FADE_MS, залпа нет.
// Обычная игра этого модуля не зовёт. Своего цикла кадров нет.
import { wavePosition } from './wordLaneWave.js'
import { isWeakDevice } from '../../../../shared/lib/deviceTier.js'

export const POP_OUT_MS = 340
export const POP_FADE_MS = 180
export const POP_PARTS = 7
export const POP_BURST_MS = 380
export const POP_REACH_PX = 44 // на сколько капля отлетает от края пилюли

export const calmPop = () => isWeakDevice() || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)

/** Кадры пилюли: y0 — её высота на экране (% высоты, как у взлёта). У первого кадра scale нет — берётся «из-под анимации» (масштаб полёта data-edge) */
export function popFrames(y0, simple = false) {
  const translate = wavePosition(y0, 0)
  if (simple) return [{ offset: 0, translate, opacity: 1 }, { offset: 1, translate, opacity: 0 }]
  return [{ offset: 0, translate, opacity: 1 }, { offset: 0.42, scale: 1.22, opacity: 1 }, { offset: 0.64, scale: 1.34, opacity: 0 }, { offset: 1, translate, scale: 1.34, opacity: 0 }]
}

/** Лопнуть пилюлю el на высоте y0; delay — соседние пилюли тройки лопаются чуть позже той, по которой тапнули. → анимация */
export function startPop(el, y0, { simple = false, delay = 0 } = {}) {
  return el.animate(popFrames(y0, simple), { duration: simple ? POP_FADE_MS : POP_OUT_MS, delay, easing: simple ? 'ease-out' : 'cubic-bezier(0.3, 0, 0.4, 1)', fill: 'both' })
}

/** Капли залпа вокруг пилюли w × h: [{ x, y (старт на краю), dx, dy (отлёт) }] — равномерно по кругу, через одну чуть дальше (без случайности: кадр одинаков у всех) */
export function popParts(w, h, n = POP_PARTS) {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n + 0.22, reach = POP_REACH_PX * (i % 2 ? 1 : 0.72)
    const x = Math.cos(a) * (w / 2), y = Math.sin(a) * (h / 2)
    return { x: +x.toFixed(1), y: +y.toFixed(1), dx: +(Math.cos(a) * reach).toFixed(1), dy: +(Math.sin(a) * reach).toFixed(1) }
  })
}

/** Залп вокруг рамки rect цветом color; host — куда класть узел (по умолчанию body). → узел или null (нет DOM / спокойный режим) */
export function popBurst(rect, color = '#ffffff', { delay = 0, host = globalThis.document?.body, calm = calmPop() } = {}) {
  if (!host || !rect || calm || !(rect.width > 0)) return null
  const doc = host.ownerDocument, box = doc.createElement('i')
  box.className = 'wlPopFx'
  box.style.cssText = `position:fixed;left:${(rect.left + rect.width / 2).toFixed(1)}px;top:${(rect.top + rect.height / 2).toFixed(1)}px;width:0;height:0;pointer-events:none;z-index:10001;contain:layout style`
  const ring = doc.createElement('i')
  ring.style.cssText = `position:absolute;left:${(-rect.width / 2).toFixed(1)}px;top:${(-rect.height / 2).toFixed(1)}px;width:${rect.width.toFixed(1)}px;height:${rect.height.toFixed(1)}px;box-sizing:border-box;border:2px solid ${color};border-radius:999px;opacity:0`
  box.appendChild(ring)
  const opt = { duration: POP_BURST_MS, delay: delay + POP_OUT_MS * 0.38, easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)', fill: 'forwards' } // залп — в миг, когда пилюля лопается; до него узлы невидимы (opacity 0 в стиле, fill без «назад»)
  ring.animate([{ opacity: 0.85, transform: 'scale(1.18)' }, { opacity: 0, transform: 'scale(1.5, 1.32)' }], opt)
  let last = null
  for (const [i, p] of popParts(rect.width, rect.height).entries()) {
    const d = doc.createElement('i')
    d.style.cssText = `position:absolute;left:${p.x - 3.5}px;top:${p.y - 3.5}px;width:7px;height:7px;border-radius:50%;background:${i % 3 ? color : '#ffffff'};opacity:0`
    box.appendChild(d)
    last = d.animate([{ opacity: 1, transform: 'translate(0,0) scale(1)' }, { opacity: 0.9, offset: 0.6 }, { opacity: 0, transform: `translate(${p.dx}px,${p.dy}px) scale(0.35)` }], opt)
  }
  host.appendChild(box)
  const drop = () => box.remove()
  last?.finished?.then(drop).catch(drop)
  return box
}
