import { useEffect } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-01: «на маленьком экране панель не должна перекрывать лицо Мии»; «Мия ещё крупнее на 30 %»; «картинки не так высоко над облачком»).
// Сцена стоит НЕподвижно; её масштаб и сдвиг считаются по высоте экрана H и панели P: линия подбородка Мии (≈ 0,88 высоты сцены) — у верха панели (лицо над панелью, грудь и лапы под ней),
// масштаб k — максимальный, при котором над Мией ещё помещаются облачко (≈ 0,29·H·k над подбородком) и ряд картинок (≈ 88 px) под верхней строкой (≈ 56 px): k ≤ (линия − 152) / (0,29·H),
// не больше KMAX = 1,48 (= прежние 1,14 + 30 %) и не меньше 0,92. Картинки ставятся прямо над облачком (--dlg-cards-top). Пишется переменными на корне (без state: React размеры не видит);
// панель, пока говорит Мия, уезжает вниз, но её высота (offsetHeight) постоянна — сцена не прыгает.
export const KMAX = 1.48
const CHIN = 0.88      // подбородок Мии в долях высоты сцены (до масштаба)
const BUBBLE = 0.29    // от подбородка до верха облачка, в долях высоты сцены × k
const TOP_BAND = 56    // верхняя строка (закрыть, огоньки, Пит)
const CARDS_H = 88     // ряд картинок вариантов с зазором

const EYES = 0.8       // линия глаз Мии в долях высоты сцены (до масштаба)

// Глаза Мии — по центру экрана по вертикали (владелец 2026-12-03); масштаб — наибольший, при котором над облачком ещё помещается ряд картинок под верхней строкой.
// На низком экране (подбородок при этом ушёл бы под панель) действует прежнее правило: подбородок у верха панели.
export function fitOf(H, P) {
  const line = H - P - 4
  let k = Math.min(KMAX, Math.max(0.92, (H / 2 - TOP_BAND - CARDS_H) / ((BUBBLE - (CHIN - EYES)) * H)))
  let chin = H / 2 + (CHIN - EYES) * H * k
  let shift = Math.round(-(EYES - 0.5) * H * k)
  if (chin > line) {
    k = Math.min(KMAX, Math.max(0.92, (line - TOP_BAND - CARDS_H) / (BUBBLE * H)))
    shift = Math.round(0.5 * H - (CHIN - 0.5) * H * k - P - 4)
    chin = line
  }
  const bubbleTop = chin - BUBBLE * H * k
  return { k, shift, cardsTop: Math.max(TOP_BAND - 8, Math.round(bubbleTop - CARDS_H)) }
}

export function useSceneFit(rootRef, panelRef) {
  useEffect(() => {
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel || typeof ResizeObserver === 'undefined') return undefined
    const apply = () => {
      const { k, shift, cardsTop } = fitOf(root.clientHeight, panel.offsetHeight)
      root.style.setProperty('--dlg-k', String(k))
      root.style.setProperty('--dlg-shift', `${shift}px`)
      root.style.setProperty('--dlg-cards-top', `${cardsTop}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(root)
    ro.observe(panel)
    return () => ro.disconnect()
  }, [rootRef, panelRef])
}
