import { useEffect } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-01: «на маленьком экране, как iPhone 12 mini, панель не должна перекрывать лицо Мии»): сцена стоит НЕподвижно, но её сдвиг и масштаб
// считаются по размерам экрана и панели — чтобы лапы Мии были у верха панели, а лицо и грудь над ней. Формула: якорь «лапы» ≈ 0,92 высоты сцены; масштаб k растёт до 1,14, пока над панелью есть место
// (свободная высота A / 340, не меньше 0,92); сдвиг = 0,5·H − 0,42·H·k − P − 6. Пишется переменными --dlg-shift / --dlg-k на корне (без state: React размеры не видит); панель, пока говорит Мия,
// уезжает вниз, но её высота (offsetHeight) постоянна — сцена не прыгает.
export function fitOf(H, P) {
  const A = H - P
  const k = Math.min(1.14, Math.max(0.92, A / 340))
  return { k, shift: Math.round(0.5 * H - 0.42 * H * k - P - 6) }
}

export function useSceneFit(rootRef, panelRef) {
  useEffect(() => {
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel || typeof ResizeObserver === 'undefined') return undefined
    const apply = () => {
      const { k, shift } = fitOf(root.clientHeight, panel.offsetHeight)
      root.style.setProperty('--dlg-k', String(k))
      root.style.setProperty('--dlg-shift', `${shift}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(root)
    ro.observe(panel)
    return () => ro.disconnect()
  }, [rootRef, panelRef])
}
