import { useEffect, useRef } from 'react'

// Кольца вокруг слушающей пилюли репетиции (.plsnWaves, как волны микрофона в кафе): реагируют на голос. Уровень приходит кусками от слушателя фраз (lessonHear onLevel — тот же микрофон, нового getUserMedia нет),
// пишется не в состояние React, а прямо в стиль трёх колец; один requestAnimationFrame на экран и только пока микрофон слушает пилюлю (on).
export const levelOf = rms => Math.min(1, Math.sqrt(Math.max(0, (rms || 0) - 0.003) / 0.09)) // rms микрофона → 0…1: тихая речь iPhone 0,003–0,005, обычная 0,03–0,1
const FADE = 0.9 // спад уровня за кадр, когда новых кусков нет

const DIM = [1, 0.6, 0.3] // каждое следующее наружу кольцо тусклее — при любом уровне голоса
/** Кольцо k (0 — ближнее): прозрачность и размах по уровню v */
export const ringStyle = (v, k) => ({ opacity: (Math.min(1, 0.4 + v * 0.6) * DIM[k]).toFixed(2), scale: `${(1 + v * 0.012 * (k + 1)).toFixed(3)} ${(1 + v * 0.07 * (k + 1)).toFixed(3)}` })

export function useEarWaves(rootRef, on) {
  const level = useRef(0)
  useEffect(() => {
    if (!on) return undefined
    let raf = 0, shown = 0, last = ''
    level.current = 0
    const frame = () => {
      shown += (level.current - shown) * 0.35
      level.current *= FADE
      const key = shown.toFixed(2)
      if (key !== last) {
        const rings = rootRef.current?.querySelectorAll('.plsnWaves i') ?? []
        rings.forEach((n, k) => Object.assign(n.style, ringStyle(shown, k)))
        if (rings.length) last = key
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [on, rootRef])
  const push = useRef(rms => { level.current = Math.max(level.current, levelOf(rms)) })
  return push
}
