import { useCallback, useEffect, useRef, useState } from 'react'
import { watchDive } from './lessonDive.js'

// Обёртка репетиции в финале: hidden — ещё под переходом из чата; когда Пит ныряет в конце репетиции, onDive() решает, уходим ли в кафе (стрелка «назад» тоже ныряет — тогда false),
// и тогда весь экран репетиции растворяется поверх уже смонтированного экрана загрузки.
export default function LessonWrap({ hidden, onDive, children }) {
  const [leaving, setLeaving] = useState(false)
  const cb = useRef(onDive)
  useEffect(() => { cb.current = onDive })
  const ref = useCallback(node => watchDive(node, () => { if (cb.current?.()) setLeaving(true) }), [])
  return <div ref={ref} className={`dlgLessonWrap${hidden ? ' is-hidden' : ''}${leaving ? ' is-leaving' : ''}`}>{children}</div>
}
