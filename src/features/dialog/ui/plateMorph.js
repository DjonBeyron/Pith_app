import { useLayoutEffect, useRef } from 'react'

// Подложка перевода слова у аватара Пита (владелец 2026-12-23: «растягиваться и сужаться, а не резко меняться»). Плашка не пересоздаётся: текст сразу встаёт в новую ширину, а подложка
// едет к ней от прежней — только transform: левый торец сдвигается, середина тянется от правого края (правый привязан к аватару), правый торец стоит. Торцы не растягиваются — углы и рамка не искажаются.
export const MORPH_MS = 200
export const CAPS = 34 // оба торца без нахлёста: середина уже плашки на столько (dialog-pit.css)

/** Старт анимации при переходе ширины from → to: сдвиг левого торца и растяжение середины (конец — 0 и 1) */
export const morphFrom = (from, to) => ({ dx: to - from, scale: Math.max(0, from - CAPS) / Math.max(1, to - CAPS) })

/** boxRef — плашка с .dlgToastsBg внутри; key — id перевода на экране (null — плашки нет) */
export function usePlateMorph(boxRef, key) {
  const width = useRef(null)
  const running = useRef([])
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || key == null) { width.current = null; return }
    const to = box.offsetWidth, left = box.querySelector('.dlgToastsBg .is-l'), mid = box.querySelector('.dlgToastsBg .is-m')
    let from = width.current
    width.current = to
    if (from == null || !left?.animate || !mid?.animate) return
    if (running.current.some(a => a.playState === 'running')) from -= new DOMMatrixReadOnly(getComputedStyle(left).transform).m41 // тап посреди хода — продолжаем с того, что видно
    running.current.forEach(a => a.cancel())
    running.current = []
    if (from === to || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const { dx, scale } = morphFrom(from, to), how = { duration: MORPH_MS, easing: 'ease-out' }
    running.current = [left.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0px)' }], how), mid.animate([{ transform: `scaleX(${scale})` }, { transform: 'scaleX(1)' }], how)]
  }, [boxRef, key])
}
