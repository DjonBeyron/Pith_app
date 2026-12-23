import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pizzaThud } from './bellSound.js'

// Место предмета в очереди падений сцены (dropQueue.js): занимается один раз при появлении предмета, ДО первой отрисовки (useLayoutEffect — предмет не мигает в воздухе).
// Возвращает { delay, hit } (мс) или null, пока место не занято; звук удара — в момент касания стола, из того же числа, что и задержка анимации.
export function useDropSlot(queue, wait) {
  const [slot, setSlot] = useState(null)
  const claimed = useRef(false)
  useLayoutEffect(() => {
    if (claimed.current) return
    claimed.current = true
    setSlot(queue.claim(performance.now(), wait))
  }, [queue, wait])
  useEffect(() => {
    if (!slot) return undefined
    const t = setTimeout(() => pizzaThud(), slot.hit)
    return () => clearTimeout(t)
  }, [slot])
  return slot
}

/** Стиль предмета: пока места нет — скрыт; потом --drop-delay для CSS-анимации падения (dialog-pizza.css) */
export const dropStyle = slot => (slot ? { '--drop-delay': `${slot.delay}ms` } : { visibility: 'hidden' })
