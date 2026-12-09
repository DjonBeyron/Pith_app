import { useEffect } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-03: «Мия ниже», «крупнее на 20 %», «по центру относительно своих глаз», «барная стойка перед Мией»).
// Сцена стоит НЕподвижно; её масштаб и сдвиг считаются по высоте экрана H и панели P. Над панелью — столешница барной стойки (COUNTER px, .dlgCounter); линия ошейника Мии (COLLAR высоты
// сцены) — у края столешницы: над стойкой голова и ошейник. Масштаб k — наибольший, при котором над головой Мии ещё помещаются облачко (≈ BUB_PX на экране) и ряд
// картинок (≈ 88 px) под верхней строкой (≈ 56 px); не больше KMAX = 1,78 и не меньше 0,92. По горизонтали сцена сдвинута так, чтобы СЕРЕДИНА ГЛАЗ Мии была на оси экрана (спрайт с хвостом
// несимметричен): замер .cat-eyes, --dlg-dx. Пишется переменными на корне (без state: React размеры не видит); панель, пока говорит Мия, уезжает вниз, но её высота постоянна — сцена не прыгает.
export const KMAX = 1.42 // владелец 2026-12-04: «Мию делаем меньше на 20 %» (было 1,78)
export const COLLAR = 0.895 // линия под кулоном Мии (ошейник и кулон целиком над стойкой), в долях высоты сцены до масштаба
export const HEAD = 0.168   // от этой линии до кончиков ушей, в долях высоты сцены × k
export const LOWER = 0.1    // Мия сидит ниже на 10 % своей видимой высоты (владелец 2026-12-09): ошейник уходит под край столешницы
export const COUNTER = 46   // столешница стойки (вид сверху) и её кромка над панелью, px
export const TAIL = 18      // хвостик облачка и зазор до ушей, px сцены (× k на экране): облачко ушей не касается
export const BUB_PX = 116   // облачко в две строки + зазор до картинок, px экрана (шрифт облачка от масштаба не зависит)
const TOP_BAND = 56         // верхняя строка (назад, звёзды, Пит)
const CARDS_H = 88          // ряд картинок вариантов

export function fitOf(H, P) {
  const line = H - P - COUNTER
  const k = Math.min(KMAX, Math.max(0.92, (line - TOP_BAND - CARDS_H - BUB_PX) / (HEAD * H + TAIL)))
  const drop = LOWER * HEAD * H * k
  const shift = Math.round(line - H / 2 - (COLLAR - 0.5) * H * k + drop)
  const bubbleTop = line + drop - (HEAD * H + TAIL) * k - BUB_PX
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
      root.style.setProperty('--dlg-panel-h', `${panel.offsetHeight}px`)
      const eyes = root.querySelector('.cat-eyes')?.getBoundingClientRect(), box = root.getBoundingClientRect()
      if (eyes?.width && !root.hasAttribute('data-side')) root.style.setProperty('--dlg-dx', `${Math.round((parseFloat(root.style.getPropertyValue('--dlg-dx')) || 0) + box.left + box.width / 2 - eyes.left - eyes.width / 2)}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(root)
    ro.observe(panel)
    return () => ro.disconnect()
  }, [rootRef, panelRef])
}
