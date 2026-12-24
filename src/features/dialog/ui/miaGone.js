import { useCallback, useEffect, useRef, useState } from 'react'

// Когда Мия убегает за край: ученик молчит (автозапись прошла в тишине). Пока на экране перевод нажатого слова (слово подсвечено, плашка Пита), она не уходит (владелец 2026-12-23):
// уход откладывается; плашка погасла сама — отсчёт идёт заново, и без действий ученика Мия уходит, как обычно. Запись, ответ, новая реплика отсчёт отменяют.
export const AFTER_TIP_MS = 4000
const RETRY_MS = 1000

/** Через сколько Мии можно уйти: null — пока нельзя (плашка на экране), 0 — сразу, иначе мс после погасшей плашки */
export function goneDelay({ tipOn = false, tipEndAt = null, now = 0 }) {
  if (tipOn) return null
  return tipEndAt == null ? 0 : Math.max(0, AFTER_TIP_MS - (now - tipEndAt))
}

/** npcKey — реплика Мии на экране; listening — ждём ответа; busyRef — ученик говорит или печатает. { goneAt, ignore(), stay(), onTip(on) } */
export function useMiaGone({ npcKey, listening, busyRef }) {
  const [goneAt, setGoneAt] = useState(-1)
  const [pending, setPending] = useState(-1) // реплика, на которую уже не ответили, но уход отложен
  const [tipOn, setTipOn] = useState(false)
  const tip = useRef({ on: false, endAt: null })
  const onTip = useCallback(on => {
    if (tip.current.on && !on) tip.current.endAt = performance.now()
    tip.current.on = on
    setTipOn(on)
  }, [])
  const ignore = useCallback(() => {
    const wait = goneDelay({ tipOn: tip.current.on, tipEndAt: tip.current.endAt, now: performance.now() })
    if (wait === 0) setGoneAt(npcKey); else setPending(npcKey)
  }, [npcKey])
  const stay = useCallback(() => { setPending(-1); setGoneAt(-1) }, [])
  useEffect(() => {
    if (pending !== npcKey || !listening) return undefined
    const wait = goneDelay({ tipOn, tipEndAt: tip.current.endAt, now: performance.now() })
    if (wait == null) return undefined
    let t = 0
    const go = () => { if (busyRef.current) { t = setTimeout(go, RETRY_MS); return } setPending(-1); setGoneAt(npcKey) }
    t = setTimeout(go, wait)
    return () => clearTimeout(t)
  }, [pending, npcKey, listening, tipOn, busyRef])
  return { goneAt, ignore, stay, onTip }
}
