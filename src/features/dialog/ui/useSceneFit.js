import { useEffect } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-03: «Мию посадить ниже — из-за панели торчат голова и ошейник с небольшим запасом»; «Мию крупнее на 20 %»).
// Сцена стоит НЕподвижно; её масштаб и сдвиг считаются по высоте экрана H и панели P: линия чуть ниже ошейника Мии (COLLAR высоты сцены) — у верха панели (голова и ошейник над панелью,
// грудь и лапы под ней). Масштаб k — наибольший, при котором над ушами Мии ещё помещаются облачко (≈ BUB_PX на экране + хвостик) и ряд картинок (≈ 88 px) под верхней строкой (≈ 56 px);
// не больше KMAX = 1,78 (= прежние 1,48 + 20 %) и не меньше 0,92. Картинки ставятся над облачком (--dlg-cards-top; точнее — DialogVisual по замеру). Пишется переменными на корне
// (без state: React размеры не видит); панель, пока говорит Мия, уезжает вниз, но её высота (offsetHeight) постоянна — сцена не прыгает.
export const KMAX = 1.78
export const COLLAR = 0.885 // линия под ошейником Мии (с запасом), в долях высоты сцены до масштаба
export const HEAD = 0.158   // от этой линии до кончиков ушей, в долях высоты сцены × k
const TAIL = 20             // хвостик облачка и зазор до ушей, px сцены (× k на экране)
const BUB_PX = 114          // облачко в две строки + зазор до картинок, px экрана (шрифт облачка от масштаба не зависит)
const TOP_BAND = 56         // верхняя строка (назад, звёзды, Пит)
const CARDS_H = 88          // ряд картинок вариантов

export function fitOf(H, P) {
  const line = H - P - 4
  const k = Math.min(KMAX, Math.max(0.92, (line - TOP_BAND - CARDS_H - BUB_PX) / (HEAD * H + TAIL)))
  const shift = Math.round(line - H / 2 - (COLLAR - 0.5) * H * k)
  const bubbleTop = line - (HEAD * H + TAIL) * k - BUB_PX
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
