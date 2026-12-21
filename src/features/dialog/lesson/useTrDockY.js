import { useLayoutEffect, useState } from 'react'

// Вертикальное положение кружка перевода (LessonTrDock.jsx): центр строки перевода текущей фразы сверху (двустрочная английская фраза — кружок ниже), нет перевода — под последней строкой фразы.
// Меряется по вёрстке (offsetTop — без учёта анимации въезда), пересчитывается при смене фразы и при изменении размеров; нет фразы — остаётся прежнее место. Возвращает px от верха сцены (центр кружка) | null.
export function useTrDockY(rootRef, key) {
  const [y, setY] = useState(null)
  useLayoutEffect(() => {
    const top = rootRef.current?.querySelector('[data-testid=lesson-top]')
    if (!top) return undefined
    const measure = () => {
      const line = top.querySelector('.plsnTrLine'), en = top.querySelector('.plsnEn')
      const v = line ? top.offsetTop + line.offsetTop + line.offsetHeight / 2 : en ? top.offsetTop + en.offsetTop + en.offsetHeight + 4 + 13 : null
      if (v != null) setY(Math.round(v))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(top)
    return () => ro.disconnect()
  }, [rootRef, key])
  return y
}
